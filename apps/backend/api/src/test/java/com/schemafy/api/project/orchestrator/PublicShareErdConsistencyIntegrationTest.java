package com.schemafy.api.project.orchestrator;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.invocation.InvocationOnMock;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import com.schemafy.api.erd.controller.dto.response.SchemaSnapshotsResponse;
import com.schemafy.api.erd.service.SchemaSnapshotOrchestrator;
import com.schemafy.api.testsupport.project.ProjectHttpTestSupport;
import com.schemafy.core.erd.schema.application.port.in.CreateSchemaCommand;
import com.schemafy.core.erd.schema.application.port.in.CreateSchemaUseCase;
import com.schemafy.core.erd.table.application.port.in.CreateTableCommand;
import com.schemafy.core.erd.table.application.port.in.CreateTableUseCase;
import com.schemafy.core.project.application.access.ProjectAccessRequesterContext;
import com.schemafy.core.project.application.port.in.AccessShareLinkQuery;
import com.schemafy.core.project.domain.Project;
import com.schemafy.core.project.domain.ProjectRole;
import com.schemafy.core.project.domain.ShareLink;

import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.util.context.Context;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doAnswer;

/** r2dbc-h2 does not apply snapshot isolation, so this runs against MariaDB. */
@Testcontainers
@ActiveProfiles("test")
@SpringBootTest
@DisplayName("MariaDB 공유 ERD 조회 일관성 통합 테스트")
class PublicShareErdConsistencyIntegrationTest extends ProjectHttpTestSupport {

  private static final String DATABASE = "schemafy";
  private static final String DATABASE_USER = "schemafy";
  private static final String DATABASE_PASSWORD = "schemafy-test";

  @Container
  private static final GenericContainer<?> MARIADB = new GenericContainer<>(
      DockerImageName.parse("mariadb:11.4.13"))
      .withEnv("MARIADB_DATABASE", DATABASE)
      .withEnv("MARIADB_USER", DATABASE_USER)
      .withEnv("MARIADB_PASSWORD", DATABASE_PASSWORD)
      .withEnv("MARIADB_ROOT_PASSWORD", "schemafy-root-test")
      .withExposedPorts(3306);

  @Autowired
  private PublicShareErdOrchestrator sut;

  @Autowired
  private CreateSchemaUseCase createSchemaUseCase;

  @Autowired
  private CreateTableUseCase createTableUseCase;

  @MockitoSpyBean
  private SchemaSnapshotOrchestrator schemaSnapshotOrchestrator;

  @DynamicPropertySource
  static void configureMariaDb(DynamicPropertyRegistry registry) {
    registry.add("spring.r2dbc.url", () -> "r2dbc:mariadb://"
        + MARIADB.getHost() + ":" + MARIADB.getMappedPort(3306) + "/"
        + DATABASE);
    registry.add("spring.r2dbc.username", () -> DATABASE_USER);
    registry.add("spring.r2dbc.password", () -> DATABASE_PASSWORD);
    registry.add("spring.sql.init.schema-locations",
        () -> "classpath:ddl/mariadb/**/*.sql");
  }

  @Test
  @DisplayName("목록 조회 직후 첫 스키마가 삭제되어도 목록과 스냅샷은 같은 시점을 유지한다")
  void keepsListAndSnapshotConsistentDuringConcurrentDelete() {
    String adminId = nextId();
    Project project = saveProject(
        saveWorkspace("Workspace", "Description").getId(), "Project",
        "Description");
    addProjectMember(project.getId(), adminId, ProjectRole.ADMIN);
    ShareLink shareLink = shareLinkRepository.save(ShareLink.create(nextId(),
        project.getId(), "a".repeat(32))).block();
    Context admin = ProjectAccessRequesterContext.withRequesterId(adminId);
    String schemaId = createSchemaUseCase.createSchema(new CreateSchemaCommand(
        project.getId(), "main", "utf8mb4", "utf8mb4_general_ci"))
        .contextWrite(admin).block().result().id();
    String tableId = createTableUseCase.createTable(new CreateTableCommand(
        schemaId, "users", "utf8mb4", "utf8mb4_general_ci", null))
        .contextWrite(admin).block().result().tableId();

    doAnswer(invocation -> deleteErd()
        // Clearing the context leaves the read transaction and uses another connection.
        .contextWrite(context -> Context.empty())
        .then(Mono.defer(() -> callRealSnapshotRead(invocation))))
        .when(schemaSnapshotOrchestrator).getSchemaSnapshots(schemaId);
    AccessShareLinkQuery query = new AccessShareLinkQuery(shareLink.getCode());

    var duringDelete = sut.getInitialErd(query).block();
    var afterDelete = sut.getInitialErd(query).block();

    assertThat(duringDelete.initialSchemaId()).isEqualTo(schemaId);
    assertThat(duringDelete.initialSnapshot().snapshots())
        .containsOnlyKeys(tableId);
    assertThat(afterDelete.schemas()).isEmpty();
  }

  private Mono<Void> deleteErd() {
    return Flux.just("db_tables", "db_schemas")
        .concatMap(table -> databaseClient.sql("DELETE FROM " + table)
            .fetch().rowsUpdated())
        .then();
  }

  @SuppressWarnings("unchecked")
  private Mono<SchemaSnapshotsResponse> callRealSnapshotRead(
      InvocationOnMock invocation) {
    try {
      return (Mono<SchemaSnapshotsResponse>) invocation.callRealMethod();
    } catch (Throwable error) {
      return Mono.error(error);
    }
  }

}
