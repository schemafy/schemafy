package com.schemafy.core.project.application.service;

import org.springframework.stereotype.Service;

import com.schemafy.core.common.exception.DomainException;
import com.schemafy.core.project.application.port.in.AccessShareLinkQuery;
import com.schemafy.core.project.application.port.in.AccessShareLinkUseCase;
import com.schemafy.core.project.application.port.out.ShareLinkPort;
import com.schemafy.core.project.domain.Project;
import com.schemafy.core.project.domain.ShareLink;
import com.schemafy.core.project.domain.exception.ProjectErrorCode;
import com.schemafy.core.project.domain.exception.ShareLinkErrorCode;

import lombok.RequiredArgsConstructor;
import reactor.core.publisher.Mono;

@Service
@RequiredArgsConstructor
class AccessShareLinkService implements AccessShareLinkUseCase {

  private final ShareLinkPort shareLinkPort;
  private final ShareLinkHelper shareLinkHelper;

  @Override
  public Mono<Project> accessShareLink(AccessShareLinkQuery query) {
    if (!ShareLink.isValidCode(query.code())) {
      return Mono.error(new DomainException(ShareLinkErrorCode.NOT_FOUND));
    }
    return shareLinkPort.findByCodeAndNotDeleted(query.code())
        .switchIfEmpty(Mono.error(
            new DomainException(ShareLinkErrorCode.NOT_FOUND)))
        .flatMap(shareLinkHelper::validateShareLinkAccessible)
        .flatMap(shareLink -> shareLinkHelper.findProjectById(shareLink.getProjectId())
            .switchIfEmpty(Mono.error(
                new DomainException(ProjectErrorCode.NOT_FOUND))));
  }

}
