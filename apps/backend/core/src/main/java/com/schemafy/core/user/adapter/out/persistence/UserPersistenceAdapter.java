package com.schemafy.core.user.adapter.out.persistence;

import java.util.Set;

import com.schemafy.core.common.PersistenceAdapter;
import com.schemafy.core.user.application.port.out.CreateUserPort;
import com.schemafy.core.user.application.port.out.ExistsUserByEmailPort;
import com.schemafy.core.user.application.port.out.FindUserByEmailPort;
import com.schemafy.core.user.application.port.out.FindUserByIdPort;
import com.schemafy.core.user.application.port.out.FindUsersByIdsPort;
import com.schemafy.core.user.application.port.out.UpdateUserPasswordPort;
import com.schemafy.core.user.application.port.out.UpdateUserPort;
import com.schemafy.core.user.domain.User;

import lombok.RequiredArgsConstructor;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

@PersistenceAdapter
@RequiredArgsConstructor
class UserPersistenceAdapter implements
    ExistsUserByEmailPort,
    CreateUserPort,
    FindUserByEmailPort,
    FindUserByIdPort,
    FindUsersByIdsPort,
    UpdateUserPort,
    UpdateUserPasswordPort {

  private final UserRepository userRepository;
  private final UserMapper userMapper;

  @Override
  public Mono<Boolean> existsUserByEmail(String email) {
    return userRepository.existsByEmail(email);
  }

  @Override
  public Mono<User> createUser(User user) {
    return userRepository.save(userMapper.toEntity(user))
        .map(userMapper::toDomain);
  }

  @Override
  public Mono<User> findUserByEmail(String email) {
    return userRepository.findByEmail(email)
        .map(userMapper::toDomain);
  }

  @Override
  public Mono<User> findUserById(String userId) {
    return userRepository.findById(userId)
        .map(userMapper::toDomain);
  }

  @Override
  public Mono<User> findUserByIdForUpdate(String userId) {
    return userRepository.findByIdForUpdate(userId)
        .map(userMapper::toDomain);
  }

  @Override
  public Mono<User> findActiveUserByIdForUpdate(String userId) {
    return userRepository.findActiveByIdForUpdate(userId)
        .map(userMapper::toDomain);
  }

  @Override
  public Flux<User> findUsersByIds(Set<String> userIds) {
    return userRepository.findAllById(userIds)
        .map(userMapper::toDomain);
  }

  @Override
  public Mono<User> updateUser(User user) {
    return userRepository.save(userMapper.toEntity(user))
        .map(userMapper::toDomain);
  }

  @Override
  public Mono<Void> updateUserPassword(String userId, String encodedPassword) {
    return userRepository.updatePassword(userId, encodedPassword)
        .then();
  }

}
