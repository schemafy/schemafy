package com.schemafy.api.project.controller.dto.response;

import com.schemafy.core.project.domain.ShareLink;

public record ProjectShareLinkResponse(String code, Boolean isActive) {

  public static ProjectShareLinkResponse inactive() {
    return new ProjectShareLinkResponse(null, false);
  }

  public static ProjectShareLinkResponse of(ShareLink shareLink) {
    return new ProjectShareLinkResponse(shareLink.getCode(),
        shareLink.getIsActive());
  }

}
