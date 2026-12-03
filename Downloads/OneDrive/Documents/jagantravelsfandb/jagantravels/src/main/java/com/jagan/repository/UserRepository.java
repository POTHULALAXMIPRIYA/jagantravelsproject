package com.jagan.repository;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

import com.jagan.entity.User;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);
    Optional<User> findByMobile(String mobile);

}