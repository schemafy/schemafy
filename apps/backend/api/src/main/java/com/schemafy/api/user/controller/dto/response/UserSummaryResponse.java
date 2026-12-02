package com.schemafy.api.user.controller.dto.response;

import com.schemafy.core.user.domain.UserStatus;

public record UserSummaryResponse(String id, String name, UserStatus authorState) {
}
