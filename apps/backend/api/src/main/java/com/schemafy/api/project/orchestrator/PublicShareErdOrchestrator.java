package com.schemafy.api.project.orchestrator;

import java.util.List;
import java.util.function.Function;

import org.springframework.stereotype.Service;
import org.springframework.transaction.ReactiveTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.reactive.TransactionalOperator;
import org.springframework.transaction.support.DefaultTransactionDefinition;

import com.schemafy.api.erd.controller.dto.response.SchemaResponse;
import com.schemafy.api.erd.controller.dto.response.SchemaSnapshotsResponse;
import com.schemafy.api.erd.service.SchemaSnapshotOrchestrator;
import com.schemafy.api.project.controller.dto.response.PublicShareErdResponse;
import com.schemafy.core.common.exception.DomainException;
import com.schemafy.core.erd.schema.application.port.in.GetSchemaQuery;
import com.schemafy.core.erd.schema.application.port.in.GetSchemaUseCase;
import com.schemafy.core.erd.schema.application.port.in.GetSchemasByProjectIdQuery;
import com.schemafy.core.erd.schema.application.port.in.GetSchemasByProjectIdUseCase;
import com.schemafy.core.erd.schema.domain.Schema;
import com.schemafy.core.erd.schema.domain.exception.SchemaErrorCode;
import com.schemafy.core.project.application.access.SystemActorContext;
import com.schemafy.core.project.application.port.in.AccessShareLinkQuery;
import com.schemafy.core.project.application.port.in.AccessShareLinkUseCase;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** 공유 링크로 허용된 프로젝트의 ERD를 멤버십 없이 읽는다.
 * <p>
 * 링크 검증 뒤의 읽기는 {@link SystemActorContext}로 멤버 권한 검사를 우회한다. 우회 구간에서는 역할·소속 검사가 모두 꺼지므로 이
 * 클래스에는 조회 유스케이스만 주입하고, 클라이언트가 보낸 스키마 ID는 링크의 프로젝트에 속하는지 확인한 뒤에만 사용한다. */
@Service
public class PublicShareErdOrchestrator {

  private final AccessShareLinkUseCase accessShareLinkUseCase;
  private final GetSchemaUseCase getSchemaUseCase;
  private final GetSchemasByProjectIdUseCase getSchemasByProjectIdUseCase;
  private final SchemaSnapshotOrchestrator schemaSnapshotOrchestrator;
  private final TransactionalOperator readTransaction;

  public PublicShareErdOrchestrator(
      AccessShareLinkUseCase accessShareLinkUseCase,
      GetSchemaUseCase getSchemaUseCase,
      GetSchemasByProjectIdUseCase getSchemasByProjectIdUseCase,
      SchemaSnapshotOrchestrator schemaSnapshotOrchestrator,
      ReactiveTransactionManager transactionManager) {
    this.accessShareLinkUseCase = accessShareLinkUseCase;
    this.getSchemaUseCase = getSchemaUseCase;
    this.getSchemasByProjectIdUseCase = getSchemasByProjectIdUseCase;
    this.schemaSnapshotOrchestrator = schemaSnapshotOrchestrator;
    this.readTransaction = createReadTransaction(transactionManager);
  }

  public Mono<PublicShareErdResponse> getInitialErd(
      AccessShareLinkQuery query) {
    return readSharedProject(query, projectId -> findSchemas(projectId)
        .collectList()
        .flatMap(this::toInitialErd));
  }

  public Mono<SchemaSnapshotsResponse> getSchemaSnapshots(
      AccessShareLinkQuery query, String schemaId) {
    return readSharedProject(query, projectId -> getSchemaUseCase
        .getSchema(new GetSchemaQuery(schemaId))
        .filter(schema -> schema.projectId().equals(projectId))
        .switchIfEmpty(Mono.error(() -> new DomainException(
            SchemaErrorCode.NOT_FOUND, "Schema not found: " + schemaId)))
        .flatMap(schema -> schemaSnapshotOrchestrator
            .getSchemaSnapshots(schema.id())));
  }

  private <T> Mono<T> readSharedProject(AccessShareLinkQuery query,
      Function<String, Mono<T>> read) {
    return accessShareLinkUseCase.accessShareLink(query)
        // The bypass must never cover the share link check itself.
        .flatMap(project -> read.apply(project.getId())
            .contextWrite(SystemActorContext.asSystemActor()))
        .as(readTransaction::transactional);
  }

  private Flux<Schema> findSchemas(String projectId) {
    return getSchemasByProjectIdUseCase.getSchemasByProjectId(
        new GetSchemasByProjectIdQuery(projectId));
  }

  private Mono<PublicShareErdResponse> toInitialErd(List<Schema> schemas) {
    if (schemas.isEmpty()) {
      return Mono.just(PublicShareErdResponse.empty());
    }

    String initialSchemaId = schemas.getFirst().id();
    return schemaSnapshotOrchestrator.getSchemaSnapshots(initialSchemaId)
        .map(snapshot -> new PublicShareErdResponse(
            schemas.stream().map(SchemaResponse::from).toList(),
            initialSchemaId,
            snapshot));
  }

  private static TransactionalOperator createReadTransaction(
      ReactiveTransactionManager transactionManager) {
    DefaultTransactionDefinition definition = new DefaultTransactionDefinition();
    definition.setReadOnly(true);
    definition.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
    definition.setName("publicShareErdRead");
    return TransactionalOperator.create(transactionManager, definition);
  }

}
