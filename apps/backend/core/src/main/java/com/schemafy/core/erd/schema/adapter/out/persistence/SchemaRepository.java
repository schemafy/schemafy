package com.schemafy.core.erd.schema.adapter.out.persistence;

import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

interface SchemaRepository extends ReactiveCrudRepository<SchemaEntity, String> {

  Flux<SchemaEntity> findByProjectIdOrderByCreatedAtAscIdAsc(String projectId);

  @Query("""
      SELECT EXISTS(
        SELECT 1 FROM db_schemas
        WHERE project_id = :projectId
          AND name = :name
      )
      """)
  Mono<Boolean> existsActiveByProjectIdAndName(String projectId, String name);

}
