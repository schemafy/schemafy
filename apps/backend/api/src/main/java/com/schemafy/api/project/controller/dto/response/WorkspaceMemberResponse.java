package com.schemafy.api.project.controller.dto.response;

import java.time.Instant;

import com.schemafy.api.common.constant.UserDisplayConstants;
import com.schemafy.api.project.orchestrator.dto.WorkspaceMemberView;
import com.schemafy.core.project.domain.WorkspaceMember;
import com.schemafy.core.user.domain.User;
import com.schemafy.core.user.domain.UserStatus;

public record WorkspaceMemberResponse(String workspaceId, String userId,
    String userName, String userEmail, String role, Instant joinedAt) {

  public static WorkspaceMemberResponse of(WorkspaceMember member,
      User user) {
    boolean withdrawn = user.status() == UserStatus.INACTIVE;
    return new WorkspaceMemberResponse(
        member.getWorkspaceId(),
        user.id(),
        withdrawn ? UserDisplayConstants.WITHDRAWN_USER_LABEL : user.name(),
        withdrawn ? "" : user.email(),
        member.getRole(),
        member.getCreatedAt());
  }

  public static WorkspaceMemberResponse from(WorkspaceMemberView detail) {
    return of(detail.member(), detail.user());
  }

}
