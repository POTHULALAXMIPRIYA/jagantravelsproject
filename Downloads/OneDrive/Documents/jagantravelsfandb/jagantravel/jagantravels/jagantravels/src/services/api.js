const API_BASE_URL = "http://localhost:8080";

export const loginApi = async (emailOrMobile, password, role) => {
  // Since the Spring Boot backend looks up by email, we pass the login input as email.
  const payload = {
    email: emailOrMobile,
    password: password,
    role: role
  };

  const response = await fetch(`${API_BASE_URL}/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Login failed");
  }

  return await response.text(); // Returns "Login Successful" or "Invalid Credentials"
};

export const signupApi = async (name, email, mobile, password, role) => {
  const payload = {
    name,
    email,
    mobile,
    password,
    role
  };

  const response = await fetch(`${API_BASE_URL}/signup`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Signup failed");
  }

  return await response.text();
};
