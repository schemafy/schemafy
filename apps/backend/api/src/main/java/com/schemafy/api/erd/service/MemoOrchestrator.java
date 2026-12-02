package com.schemafy.api.erd.service;

import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import com.fasterxml.jackson.databind.JsonNode;
import com.schemafy.api.common.security.principal.AuthenticatedUser;
import com.schemafy.api.erd.controller.dto.request.CreateMemoCommentRequest;
import com.schemafy.api.erd.controller.dto.request.CreateMemoRequest;
import com.schemafy.api.erd.controller.dto.request.UpdateMemoCommentRequest;
import com.schemafy.api.erd.controller.dto.request.UpdateMemoRequest;
import com.schemafy.api.erd.controller.dto.response.MemoCommentResponse;
import com.schemafy.api.erd.controller.dto.response.MemoDetailResponse;
import com.schemafy.api.erd.controller.dto.response.MemoResponse;
import com.schemafy.api.erd.service.memo.MemoApiCommandMapper;
import com.schemafy.api.erd.service.memo.MemoApiResponseMapper;
import com.schemafy.api.user.controller.dto.response.UserSummaryResponse;
import com.schemafy.core.common.json.JsonCodec;
import com.schemafy.core.erd.memo.application.port.in.CreateMemoCommentUseCase;
import com.schemafy.core.erd.memo.application.port.in.CreateMemoUseCase;
import com.schemafy.core.erd.memo.application.port.in.GetMemoCommentsUseCase;
import com.schemafy.core.erd.memo.application.port.in.GetMemoUseCase;
import com.schemafy.core.erd.memo.application.port.in.GetMemosBySchemaIdUseCase;
import com.schemafy.core.erd.memo.application.port.in.UpdateMemoCommentUseCase;
import com.schemafy.core.erd.memo.application.port.in.UpdateMemoPositionUseCase;
import com.schemafy.core.erd.memo.domain.Memo;
import com.schemafy.core.erd.memo.domain.MemoComment;
import com.schemafy.core.erd.memo.domain.MemoDetail;
import com.schemafy.core.user.application.port.in.GetUsersByIdsQuery;
import com.schemafy.core.user.application.port.in.GetUsersByIdsUseCase;
import com.schemafy.core.user.domain.User;

import lombok.RequiredArgsConstructor;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@Service
@RequiredArgsConstructor
public class MemoOrchestrator {

  private final CreateMemoUseCase createMemoUseCase;
  private final GetMemoUseCase getMemoUseCase;
  private final GetMemosBySchemaIdUseCase getMemosBySchemaIdUseCase;
  private final UpdateMemoPositionUseCase updateMemoPositionUseCase;
  private final CreateMemoCommentUseCase createMemoCommentUseCase;
  private final GetMemoCommentsUseCase getMemoCommentsUseCase;
  private final UpdateMemoCommentUseCase updateMemoCommentUseCase;
  private final GetUsersByIdsUseCase getUsersByIdsUseCase;
  private final MemoApiCommandMapper commandMapper;
  private final MemoApiResponseMapper responseMapper;
  private final JsonCodec jsonCodec;

  public Mono<MemoDetailResponse> createMemo(CreateMemoRequest request,
      AuthenticatedUser user) {
    return createMemoUseCase.createMemo(
        commandMapper.toCreateMemoCommand(request, user))
        .flatMap(this::buildMemoDetailResponse);
  }

  public Mono<MemoDetailResponse> getMemo(String memoId) {
    return getMemoUseCase.getMemo(
        commandMapper.toGetMemoQuery(memoId))
        .flatMap(this::buildMemoDetailResponse);
  }

  public Flux<MemoResponse> getMemosBySchemaId(String schemaId) {
    return getMemosBySchemaIdUseCase.getMemosBySchemaId(
        commandMapper.toGetMemosBySchemaIdQuery(schemaId))
        .collectList()
        .flatMapMany(this::mapMemosToResponses);
  }

  public Mono<MemoResponse> updateMemo(String memoId,
      UpdateMemoRequest request, AuthenticatedUser user) {
    return updateMemoPositionUseCase.updateMemoPosition(
        commandMapper.toUpdateMemoPositionCommand(memoId, request, user))
        .flatMap(memo -> getMemoAuthor(memo.authorId())
            .map(author -> responseMapper.toMemoResponse(memo, author)));
  }

  public Mono<MemoCommentResponse> createComment(String memoId,
      CreateMemoCommentRequest request, AuthenticatedUser user) {
    return createMemoCommentUseCase.createMemoComment(
        commandMapper.toCreateMemoCommentCommand(memoId, request, user))
        .flatMap(comment -> getMemoAuthor(comment.authorId())
            .map(author -> responseMapper.toMemoCommentResponse(comment,
                author)));
  }

  public Flux<MemoCommentResponse> getComments(String memoId) {
    return getMemoCommentsUseCase.getMemoComments(
        commandMapper.toGetMemoCommentsQuery(memoId))
        .collectList()
        .flatMapMany(this::mapCommentsToResponses);
  }

  public Mono<MemoCommentResponse> updateComment(String commentId,
      UpdateMemoCommentRequest request,
      AuthenticatedUser user) {
    return updateMemoCommentUseCase.updateMemoComment(
        commandMapper.toUpdateMemoCommentCommand(commentId, request,
            user))
        .flatMap(comment -> getMemoAuthor(comment.authorId())
            .map(author -> responseMapper.toMemoCommentResponse(comment,
                author)));
  }

  private Mono<MemoDetailResponse> buildMemoDetailResponse(MemoDetail detail) {
    Set<String> authorIds = detail.comments().stream()
        .map(MemoComment::authorId)
        .collect(Collectors.toSet());
    authorIds.add(detail.memo().authorId());

    return loadMemoAuthorMap(authorIds)
        .map(userMap -> {
          List<MemoCommentResponse> comments = detail.comments().stream()
              .map(comment -> responseMapper.toMemoCommentResponse(comment,
                  getMemoAuthorFromMap(userMap, comment.authorId())))
              .toList();

          return new MemoDetailResponse(
              detail.memo().id(),
              detail.memo().schemaId(),
              getMemoAuthorFromMap(userMap, detail.memo().authorId()),
              jsonCodec.fromJson(detail.memo().positions(), JsonNode.class),
              detail.memo().createdAt(),
              detail.memo().updatedAt(),
              comments);
        });
  }

  private Flux<MemoResponse> mapMemosToResponses(List<Memo> memos) {
    if (memos.isEmpty()) {
      return Flux.empty();
    }

    Set<String> authorIds = memos.stream()
        .map(Memo::authorId)
        .collect(Collectors.toSet());

    return loadMemoAuthorMap(authorIds)
        .flatMapMany(userMap -> Flux.fromIterable(memos)
            .map(memo -> responseMapper.toMemoResponse(memo,
                getMemoAuthorFromMap(userMap, memo.authorId()))));
  }

  private Flux<MemoCommentResponse> mapCommentsToResponses(
      List<MemoComment> comments) {
    if (comments.isEmpty()) {
      return Flux.empty();
    }

    Set<String> authorIds = comments.stream()
        .map(MemoComment::authorId)
        .collect(Collectors.toSet());

    return loadMemoAuthorMap(authorIds)
        .flatMapMany(userMap -> Flux.fromIterable(comments)
            .map(comment -> responseMapper.toMemoCommentResponse(comment,
                getMemoAuthorFromMap(userMap, comment.authorId()))));
  }

  private Mono<Map<String, UserSummaryResponse>> loadMemoAuthorMap(
      Set<String> userIds) {
    if (userIds.isEmpty()) {
      return Mono.just(Collections.emptyMap());
    }
    return getUsersByIdsUseCase.getUsersByIds(new GetUsersByIdsQuery(userIds))
        .collectMap(User::id,
            responseMapper::toUserSummaryResponse);
  }

  private Mono<UserSummaryResponse> getMemoAuthor(String userId) {
    return loadMemoAuthorMap(Collections.singleton(userId))
        .map(userMap -> getMemoAuthorFromMap(userMap, userId));
  }

  private UserSummaryResponse getMemoAuthorFromMap(
      Map<String, UserSummaryResponse> userMap, String userId) {
    UserSummaryResponse author = userMap.get(userId);
    return author == null ? responseMapper.unknownMemoAuthor(userId) : author;
  }

}
