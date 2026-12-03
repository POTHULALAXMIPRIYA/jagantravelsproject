package com.jagan.controller;

import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.entity.User;
import com.jagan.repository.UserRepository;

@RestController
@RequestMapping("/api/users")
@CrossOrigin(origins = "http://localhost:5173")
public class UserController {

    @Autowired
    private UserRepository repo;

    @PutMapping("/{id}")
    public User updateProfile(@PathVariable Long id,
                              @RequestBody User updatedUser) {

        Optional<User> optionalUser = repo.findById(id);

        if (optionalUser.isPresent()) {

            User user = optionalUser.get();

            user.setFullName(updatedUser.getFullName());
            user.setMobile(updatedUser.getMobile());
            user.setDob(updatedUser.getDob());
            user.setGender(updatedUser.getGender());

            return repo.save(user);
        }

        return null;
    }

    @GetMapping("/{id}")
    public User getUser(@PathVariable Long id) {

        return repo.findById(id).orElse(null);
    }
}