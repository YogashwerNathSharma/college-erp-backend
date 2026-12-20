import axios from "axios";
import { API_URL } from "../config/api.config";

//////////////////////////////////////////////////////
// 🔐 AUTH SERVICE
//////////////////////////////////////////////////////

export interface LoginPayload {
  email: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    studentId: string;
    tenantId: string;
    photo?: string;
  };
}

export const authService = {
  /**
   * Login student
   */
  async login(payload: LoginPayload): Promise<LoginResponse> {
    const res = await axios.post(`${API_URL}/auth/login`, payload);
    const body = res.data || {};
    // Backend returns { success, token, refreshToken, data: user }.
    // Also tolerate nested { data: { token, user } } if the contract changes.
    const token = body.token || body.data?.token;
    const user = body.user || body.data?.user || (body.data && !body.data.token ? body.data : null);
    if (token) {
      localStorage.setItem("student_token", token);
      if (user) {
        localStorage.setItem("student_user", JSON.stringify(user));
      } else {
        localStorage.removeItem("student_user");
      }
    }
    return { token, user } as LoginResponse;
  },

  /**
   * Logout student
   */
  logout(): void {
    localStorage.removeItem("student_token");
    localStorage.removeItem("student_user");
  },

  /**
   * Get stored token
   */
  getToken(): string | null {
    return localStorage.getItem("student_token");
  },

  /**
   * Get stored user
   */
  getUser(): LoginResponse["user"] | null {
    const user = localStorage.getItem("student_user");
    if (!user || user === "undefined" || user === "null") return null;
    try {
      return JSON.parse(user);
    } catch {
      return null;
    }
  },

  /**
   * Check if authenticated
   */
  isAuthenticated(): boolean {
    return !!this.getToken();
  },

  /**
   * Get auth headers
   */
  getAuthHeaders() {
    return {
      headers: {
        Authorization: `Bearer ${this.getToken()}`,
      },
    };
  },
};
