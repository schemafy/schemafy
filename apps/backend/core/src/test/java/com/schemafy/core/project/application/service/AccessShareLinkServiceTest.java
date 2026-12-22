package com.schemafy.core.project.application.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import com.schemafy.core.common.exception.DomainException;
import com.schemafy.core.project.application.port.in.AccessShareLinkQuery;
import com.schemafy.core.project.application.port.out.ProjectPort;
import com.schemafy.core.project.application.port.out.ShareLinkPort;
import com.schemafy.core.project.domain.Project;
import com.schemafy.core.project.domain.ShareLink;
import com.schemafy.core.project.domain.exception.ProjectErrorCode;
import com.schemafy.core.project.domain.exception.ShareLinkErrorCode;

import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import static org.mockito.BDDMockito.given;
import static org.mockito.BDDMockito.then;

@ExtendWith(MockitoExtension.class)
@DisplayName("AccessShareLinkService")
class AccessShareLinkServiceTest {

  private static final String PROJECT_ID = "project-id";
  private static final String SHARE_LINK_ID = "share-link-id";
  private static final String SHARE_LINK_CODE = "0123456789abcdef0123456789abcdef";
  private static final String INACTIVE_SHARE_LINK_CODE = "11111111111111111111111111111111";
  private static final String MISSING_PROJECT_SHARE_LINK_CODE = "22222222222222222222222222222222";

  @Mock
  private ProjectPort projectPort;

  @Mock
  private ShareLinkPort shareLinkPort;

  @Test
  @DisplayName("활성 공유 링크로 프로젝트를 조회한다")
  void returnsProjectForActiveLink() {
    given(shareLinkPort.findByCodeAndNotDeleted(SHARE_LINK_CODE))
        .willReturn(Mono.just(shareLink(true)));
    given(projectPort.findByIdAndNotDeleted(PROJECT_ID)).willReturn(Mono.just(project()));

    StepVerifier.create(service().accessShareLink(query(SHARE_LINK_CODE)))
        .expectNextMatches(project -> PROJECT_ID.equals(project.getId()))
        .verifyComplete();
  }

  @Test
  @DisplayName("비활성이거나 프로젝트가 없는 공유 링크는 거부한다")
  void rejectsInactiveLinkOrMissingProject() {
    given(shareLinkPort.findByCodeAndNotDeleted(INACTIVE_SHARE_LINK_CODE))
        .willReturn(Mono.just(shareLink(false)));

    StepVerifier.create(service().accessShareLink(query(INACTIVE_SHARE_LINK_CODE)))
        .expectErrorMatches(DomainException.hasErrorCode(ShareLinkErrorCode.INVALID_LINK))
        .verify();

    given(shareLinkPort.findByCodeAndNotDeleted(MISSING_PROJECT_SHARE_LINK_CODE))
        .willReturn(Mono.just(shareLink(true)));
    given(projectPort.findByIdAndNotDeleted(PROJECT_ID)).willReturn(Mono.empty());

    StepVerifier.create(service().accessShareLink(query(MISSING_PROJECT_SHARE_LINK_CODE)))
        .expectErrorMatches(DomainException.hasErrorCode(ProjectErrorCode.NOT_FOUND))
        .verify();
  }

  @Test
  @DisplayName("잘못된 code 형식은 저장소 조회 없이 찾을 수 없음으로 처리한다")
  void rejectsMalformedCodeBeforeLookup() {
    StepVerifier.create(service().accessShareLink(query("NOT-A-VALID-CODE")))
        .expectErrorMatches(DomainException.hasErrorCode(ShareLinkErrorCode.NOT_FOUND))
        .verify();

    then(shareLinkPort).shouldHaveNoInteractions();
  }

  private AccessShareLinkService service() {
    return new AccessShareLinkService(shareLinkPort, new ShareLinkHelper(projectPort));
  }

  private AccessShareLinkQuery query(String code) {
    return new AccessShareLinkQuery(code);
  }

  private ShareLink shareLink(boolean active) {
    ShareLink shareLink = ShareLink.create(SHARE_LINK_ID, PROJECT_ID, SHARE_LINK_CODE);
    if (active) {
      shareLink.activate();
    } else {
      shareLink.deactivate();
    }
    return shareLink;
  }

  private Project project() {
    return Project.create(PROJECT_ID, "workspace-id", 1, "Project", "Description");
  }

}
