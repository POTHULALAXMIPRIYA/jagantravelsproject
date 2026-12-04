import axios from "axios";

export const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8080";

axios.defaults.baseURL = API_BASE_URL;

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

export const loginApi = async (emailOrMobile, password, role) => {
  const response = await apiClient.post("/api/auth/login", {
    email: emailOrMobile,
    password,
    role: role?.toUpperCase(),
  });
  return response.data;
};

export const signupApi = async (fullName, email, mobile, password, role) => {
  const response = await apiClient.post("/api/auth/register", {
    fullName,
    email,
    mobile,
    password,
    role: role?.toUpperCase(),
  });
  return response.data;
};
