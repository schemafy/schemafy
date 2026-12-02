package com.schemafy.api.erd.controller.dto.response;

import java.time.Instant;
import java.util.List;

import com.fasterxml.jackson.databind.JsonNode;
import com.schemafy.api.user.controller.dto.response.UserSummaryResponse;

public record MemoDetailResponse(
    String id,
    String schemaId,
    UserSummaryResponse author,
    JsonNode positions,
    Instant createdAt,
    Instant updatedAt,
    List<MemoCommentResponse> comments) {
}
