package com.schemafy.api.project.controller.dto.response;

import java.util.List;

import com.schemafy.api.erd.controller.dto.response.SchemaResponse;
import com.schemafy.api.erd.controller.dto.response.SchemaSnapshotsResponse;

public record PublicShareErdResponse(
    List<SchemaResponse> schemas,
    String initialSchemaId,
    SchemaSnapshotsResponse initialSnapshot) {

  public static PublicShareErdResponse empty() {
    return new PublicShareErdResponse(List.of(), null, null);
  }

}
