package com.schemafy.api.project.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.schemafy.api.common.constant.ApiPath;
import com.schemafy.api.erd.controller.dto.response.SchemaSnapshotsResponse;
import com.schemafy.api.project.controller.dto.response.PublicShareErdResponse;
import com.schemafy.api.project.controller.dto.response.ShareLinkAccessResponse;
import com.schemafy.api.project.orchestrator.PublicShareErdOrchestrator;
import com.schemafy.core.project.application.port.in.AccessShareLinkQuery;
import com.schemafy.core.project.application.port.in.AccessShareLinkUseCase;

import lombok.RequiredArgsConstructor;
import reactor.core.publisher.Mono;

@RestController
@RequestMapping(ApiPath.PUBLIC_API)
@RequiredArgsConstructor
public class PublicShareLinkController {

  private final AccessShareLinkUseCase accessShareLinkUseCase;
  private final PublicShareErdOrchestrator publicShareErdOrchestrator;

  @GetMapping("/share/{code}")
  public Mono<ShareLinkAccessResponse> accessByLink(
      @PathVariable String code) {
    return accessShareLinkUseCase.accessShareLink(
        new AccessShareLinkQuery(code))
        .map(ShareLinkAccessResponse::of);
  }

  @GetMapping("/share/{code}/erd")
  public Mono<PublicShareErdResponse> getSharedErd(
      @PathVariable String code) {
    return publicShareErdOrchestrator.getInitialErd(
        new AccessShareLinkQuery(code));
  }

  @GetMapping("/share/{code}/schemas/{schemaId}/snapshots")
  public Mono<SchemaSnapshotsResponse> getSharedSchemaSnapshots(
      @PathVariable String code, @PathVariable String schemaId) {
    return publicShareErdOrchestrator.getSchemaSnapshots(
        new AccessShareLinkQuery(code), schemaId);
  }

}
