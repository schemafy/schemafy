package com.schemafy.core.user.adapter.out.persistence;

import org.springframework.data.r2dbc.repository.Modifying;
import org.springframework.data.r2dbc.repository.Query;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;

import reactor.core.publisher.Mono;

interface UserRepository extends ReactiveCrudRepository<UserEntity, String> {

  Mono<Boolean> existsByEmail(String email);

  Mono<UserEntity> findByEmail(String email);

  @Query("""
      SELECT * FROM users
      WHERE id = :userId
      FOR UPDATE
      """)
  Mono<UserEntity> findByIdForUpdate(String userId);

  @Query("""
      SELECT * FROM users
      WHERE id = :userId
        AND status = 'ACTIVE'
      FOR UPDATE
      """)
  Mono<UserEntity> findActiveByIdForUpdate(String userId);

  @Modifying
  @Query("""
      UPDATE users
      SET password = :encodedPassword,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = :userId
      """)
  Mono<Long> updatePassword(String userId, String encodedPassword);

}
