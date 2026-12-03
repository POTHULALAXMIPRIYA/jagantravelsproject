package com.jagan.controller;

import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.entity.User;
import com.jagan.repository.UserRepository;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "http://localhost:5173")
public class AuthController {

    @Autowired
    private UserRepository repo;

    // REGISTER
    @PostMapping("/register")
    public String register(@RequestBody User user) {

        Optional<User> existing = repo.findByEmail(user.getEmail().trim());

        if (existing.isPresent()) {
            return "Email already exists";
        }

        user.setEmail(user.getEmail().trim());
        user.setRole(user.getRole().toUpperCase());

        repo.save(user);

        return "Registration Successful";
    }

    // LOGIN
    @PostMapping("/login")
    public Object login(@RequestBody User loginUser) {

        System.out.println("========== LOGIN REQUEST ==========");
        System.out.println("Email : " + loginUser.getEmail());
        System.out.println("Role  : " + loginUser.getRole());

        // ADMIN LOGIN
        if ("admin@jagantravels.com".equalsIgnoreCase(loginUser.getEmail().trim())
                && "admin123".equals(loginUser.getPassword())
                && "ADMIN".equalsIgnoreCase(loginUser.getRole())) {

            User admin = new User();
            admin.setId(0L);
            admin.setFullName("Admin");
            admin.setEmail("admin@jagantravels.com");
            admin.setRole("ADMIN");

            return admin;
        }

        Optional<User> user = repo.findByEmail(loginUser.getEmail().trim());

        if (user.isEmpty()) {
            System.out.println("User not found");
            return "Invalid Credentials";
        }

        User dbUser = user.get();

        System.out.println("DB Email : " + dbUser.getEmail());
        System.out.println("DB Role  : " + dbUser.getRole());

        if (!dbUser.getPassword().equals(loginUser.getPassword())) {
            System.out.println("Password mismatch");
            return "Invalid Credentials";
        }

        if (!dbUser.getRole().equalsIgnoreCase(loginUser.getRole())) {
            System.out.println("Role mismatch");
            return "Invalid Credentials";
        }

        return dbUser;
    }
}