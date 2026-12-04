package com.jagan.controller;

import java.util.Optional;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import com.jagan.entity.User;
import com.jagan.repository.UserRepository;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private UserRepository repo;

    // REGISTER
    @PostMapping("/register")
    public String register(@RequestBody User user) {
        String email = user.getEmail() != null ? user.getEmail().trim() : "";
        String mobile = user.getMobile() != null ? user.getMobile().trim() : "";

        Optional<User> existing = repo.findByEmail(email);
        if (existing.isPresent()) {
            return "Email already exists";
        }
        if (!mobile.isEmpty() && repo.findByMobile(mobile).isPresent()) {
            return "Email already exists";
        }

        user.setEmail(email);
        user.setMobile(mobile);
        String role = (user.getRole() != null && !user.getRole().isBlank()) ? user.getRole().trim().toUpperCase() : "PASSENGER";
        user.setRole(role);

        repo.save(user);

        return "Registration Successful";
    }

    // LOGIN
    @PostMapping("/login")
    public Object login(@RequestBody User loginUser) {
        String identifier = loginUser.getEmail() != null ? loginUser.getEmail().trim()
                : (loginUser.getMobile() != null ? loginUser.getMobile().trim() : "");
        String password = loginUser.getPassword() != null ? loginUser.getPassword() : "";
        String requestedRole = loginUser.getRole() != null ? loginUser.getRole().trim().toUpperCase() : "PASSENGER";

        System.out.println("========== LOGIN REQUEST ==========");
        System.out.println("Identifier : " + identifier);
        System.out.println("Role       : " + requestedRole);

        // ADMIN LOGIN (works against DB or built-in default admin)
        if ("admin@jagantravels.com".equalsIgnoreCase(identifier)
                && "admin123".equals(password)
                && "ADMIN".equalsIgnoreCase(requestedRole)) {
            Optional<User> adminInDb = repo.findByEmail("admin@jagantravels.com");
            if (adminInDb.isPresent()) {
                return adminInDb.get();
            }
            User admin = new User();
            admin.setId(0L);
            admin.setFullName("Admin");
            admin.setEmail("admin@jagantravels.com");
            admin.setRole("ADMIN");
            return admin;
        }

        Optional<User> user = repo.findByEmail(identifier);
        if (user.isEmpty() && !identifier.isEmpty()) {
            user = repo.findByMobile(identifier);
        }

        if (user.isEmpty()) {
            System.out.println("User not found");
            return "Invalid Credentials";
        }

        User dbUser = user.get();

        System.out.println("DB Email : " + dbUser.getEmail());
        System.out.println("DB Role  : " + dbUser.getRole());

        if (dbUser.getPassword() == null || !dbUser.getPassword().equals(password)) {
            System.out.println("Password mismatch");
            return "Invalid Credentials";
        }

        String dbRole = dbUser.getRole() != null ? dbUser.getRole().trim().toUpperCase() : "PASSENGER";
        boolean roleMatches = dbRole.equalsIgnoreCase(requestedRole)
                || (("PASSENGER".equals(dbRole) || "USER".equals(dbRole))
                    && ("PASSENGER".equals(requestedRole) || "USER".equals(requestedRole)));
        if (!roleMatches) {
            System.out.println("Role mismatch");
            return "Invalid Credentials";
        }

        return dbUser;
    }
}