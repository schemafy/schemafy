package com.schemafy.api.erd.service;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.schemafy.api.common.security.principal.AuthenticatedUser;
import com.schemafy.api.erd.controller.dto.request.UpdateMemoCommentRequest;
import com.schemafy.api.erd.controller.dto.request.UpdateMemoRequest;
import com.schemafy.api.erd.service.memo.MemoApiCommandMapper;
import com.schemafy.api.erd.service.memo.MemoApiResponseMapper;
import com.schemafy.core.common.exception.DomainException;
import com.schemafy.core.common.json.JsonCodec;
import com.schemafy.core.common.json.JsonObjectMetadataConverter;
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
import com.schemafy.core.erd.memo.domain.exception.MemoErrorCode;
import com.schemafy.core.user.application.port.in.GetUsersByIdsUseCase;
import com.schemafy.core.user.domain.User;
import com.schemafy.core.user.domain.UserStatus;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("MemoOrchestrator")
class MemoOrchestratorTest {

  private static final ObjectMapper objectMapper = new ObjectMapper()
      .findAndRegisterModules();

  @Mock
  CreateMemoUseCase createMemoUseCase;

  @Mock
  GetMemoUseCase getMemoUseCase;

  @Mock
  GetMemosBySchemaIdUseCase getMemosBySchemaIdUseCase;

  @Mock
  UpdateMemoPositionUseCase updateMemoPositionUseCase;

  @Mock
  CreateMemoCommentUseCase createMemoCommentUseCase;

  @Mock
  GetMemoCommentsUseCase getMemoCommentsUseCase;

  @Mock
  UpdateMemoCommentUseCase updateMemoCommentUseCase;

  @Mock
  GetUsersByIdsUseCase getUsersByIdsUseCase;

  MemoOrchestrator sut;

  @BeforeEach
  void setUp() {
    JsonCodec jsonCodec = new JsonCodec(objectMapper);
    JsonObjectMetadataConverter jsonObjectMetadataConverter = new JsonObjectMetadataConverter(jsonCodec);
    sut = new MemoOrchestrator(
        createMemoUseCase,
        getMemoUseCase,
        getMemosBySchemaIdUseCase,
        updateMemoPositionUseCase,
        createMemoCommentUseCase,
        getMemoCommentsUseCase,
        updateMemoCommentUseCase,
        getUsersByIdsUseCase,
        new MemoApiCommandMapper(),
        new MemoApiResponseMapper(jsonObjectMetadataConverter),
        jsonCodec);
  }

  @Test
  @DisplayName("getMemo: 탈퇴·누락 작성자를 가리고 활성 작성자는 유지한다")
  void getMemo_masksInactiveAndMissingAuthors() {
    Memo memo = new Memo(
        "memo-1",
        "schema-1",
        "author-1",
        "{}",
        Instant.parse("2026-01-01T00:00:00Z"),
        Instant.parse("2026-01-01T00:00:00Z"),
        null);
    MemoComment comment = new MemoComment(
        "comment-1",
        "memo-1",
        "author-2",
        "hello",
        Instant.parse("2026-01-01T00:00:00Z"),
        Instant.parse("2026-01-01T00:00:00Z"),
        null);
    MemoComment activeComment = new MemoComment(
        "comment-2",
        "memo-1",
        "author-3",
        "active author",
        Instant.parse("2026-01-01T00:00:00Z"),
        Instant.parse("2026-01-01T00:00:00Z"),
        null);

    when(getMemoUseCase.getMemo(any()))
        .thenReturn(Mono.just(new MemoDetail(memo, List.of(comment, activeComment))));

    User withdrawnUser = new User(
        "author-1",
        "author-1@example.com",
        "작성자",
        null,
        UserStatus.INACTIVE,
        null,
        null,
        Instant.parse("2026-01-02T00:00:00Z"));
    User activeUser = new User(
        "author-3",
        "author-3@example.com",
        "활성 작성자",
        null,
        UserStatus.ACTIVE,
        null,
        null,
        null);
    when(getUsersByIdsUseCase.getUsersByIds(any()))
        .thenReturn(Flux.just(withdrawnUser, activeUser));

    StepVerifier.create(sut.getMemo("memo-1"))
        .assertNext(response -> {
          assertThat(response.author().id()).isEqualTo("author-1");
          assertThat(response.author().name()).isEqualTo("Withdrawn user");
          assertThat(response.comments()).hasSize(2);
          assertThat(response.comments().get(0).author().id())
              .isEqualTo("author-2");
          assertThat(response.comments().get(0).author().name())
              .isEqualTo("Unknown");
          assertThat(response.comments().get(1).author().name())
              .isEqualTo("활성 작성자");
        })
        .verifyComplete();
  }

  @Test
  @DisplayName("updateMemo: 도메인 결과를 기존 응답 형태로 반환한다")
  void updateMemo_responseShape() throws Exception {
    var expectedPositions = objectMapper.readTree("{\"x\":100}");
    Memo updated = new Memo(
        "memo-1",
        "schema-1",
        "author-1",
        "{\"x\":100}",
        Instant.parse("2026-01-01T00:00:00Z"),
        Instant.parse("2026-01-02T00:00:00Z"),
        null);

    when(updateMemoPositionUseCase.updateMemoPosition(any()))
        .thenReturn(Mono.just(updated));

    User user = new User(
        "author-1",
        "author-1@example.com",
        "작성자",
        null,
        UserStatus.ACTIVE,
        null,
        null,
        null);
    when(getUsersByIdsUseCase.getUsersByIds(any()))
        .thenReturn(Flux.just(user));

    StepVerifier.create(sut.updateMemo(
        "memo-1",
        new UpdateMemoRequest(objectMapper.readTree("{\"x\":100,\"y\":0}")),
        AuthenticatedUser.of("author-1")))
        .assertNext(response -> {
          assertThat(response.id()).isEqualTo("memo-1");
          assertThat(response.schemaId()).isEqualTo("schema-1");
          assertThat(response.positions()).isEqualTo(expectedPositions);
          assertThat(response.author().id()).isEqualTo("author-1");
          assertThat(response.author().name()).isEqualTo("작성자");
        })
        .verifyComplete();
  }

  @Test
  @DisplayName("updateMemo: 작성자 행이 없으면 알 수 없는 사용자로 표시한다")
  void updateMemo_unknownUserFallback() throws Exception {
    Memo updated = new Memo(
        "memo-1",
        "schema-1",
        "author-1",
        "{\"x\":100}",
        Instant.parse("2026-01-01T00:00:00Z"),
        Instant.parse("2026-01-02T00:00:00Z"),
        null);

    when(updateMemoPositionUseCase.updateMemoPosition(any()))
        .thenReturn(Mono.just(updated));
    when(getUsersByIdsUseCase.getUsersByIds(any()))
        .thenReturn(Flux.empty());

    StepVerifier.create(sut.updateMemo(
        "memo-1",
        new UpdateMemoRequest(objectMapper.readTree("{\"x\":100,\"y\":0}")),
        AuthenticatedUser.of("author-1")))
        .assertNext(response -> {
          assertThat(response.author().id()).isEqualTo("author-1");
          assertThat(response.author().name()).isEqualTo("Unknown");
          assertThat(response.author().authorState()).isNull();
        })
        .verifyComplete();
  }

  @Test
  @DisplayName("updateComment: 도메인 INVALID_PARAMETER를 그대로 전달한다")
  void updateComment_invalidParameter_passthrough() {
    when(updateMemoCommentUseCase.updateMemoComment(any()))
        .thenReturn(Mono.error(new DomainException(MemoErrorCode.INVALID_PARAMETER)));

    StepVerifier.create(sut.updateComment(
        "comment-1",
        new UpdateMemoCommentRequest("body"),
        AuthenticatedUser.of("user-1")))
        .expectErrorMatches(error -> error instanceof DomainException
            && ((DomainException) error)
                .getErrorCode() == MemoErrorCode.INVALID_PARAMETER)
        .verify();
  }

}
