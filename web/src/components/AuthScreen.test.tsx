import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AuthScreen, type AuthActions } from "./AuthScreen";

const actions = (over: Partial<AuthActions> = {}): AuthActions => ({
  google: vi.fn(async () => null),
  signIn: vi.fn(async () => null),
  signUp: vi.fn(async () => null),
  forgot: vi.fn(async () => "If there's an account for a@b.co, we sent a reset link."),
  reset: vi.fn(async () => null),
  ...over,
});

const fill = (email: string | null, password: string | null) => {
  if (email !== null) fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  if (password !== null) fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
};

describe("AuthScreen", () => {
  it("signs in and finishes", async () => {
    const a = actions(),
      onDone = vi.fn();
    render(<AuthScreen actions={a} onDone={onDone} />);
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
    fill("a@b.co", "longenough");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(a.signIn).toHaveBeenCalledWith("a@b.co", "longenough");
  });

  it("checks the form before calling", () => {
    const a = actions();
    render(<AuthScreen actions={a} onDone={vi.fn()} />);
    fill("nope", "longenough");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email.");
    expect(a.signIn).not.toHaveBeenCalled();
  });

  it("shows errors from the server", async () => {
    render(<AuthScreen actions={actions({ signIn: async () => "Wrong email or password." })} onDone={vi.fn()} />);
    fill("a@b.co", "longenough");
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong email or password.");
  });

  it("toggles to create account, and shows the confirm-email note as good news", async () => {
    const a = actions({ signUp: vi.fn(async () => "Almost done: we sent a link to a@b.co.") });
    const onDone = vi.fn();
    render(<AuthScreen actions={a} onDone={onDone} />);
    fireEvent.click(screen.getByRole("button", { name: "Create one" }));
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    fill("a@b.co", "longenough");
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/Almost done/);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(screen.getByRole("heading", { name: "Welcome back" })).toBeInTheDocument();
  });

  it("continues with Google", async () => {
    const a = actions();
    render(<AuthScreen actions={a} onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue with Google" }));
    await vi.waitFor(() => expect(a.google).toHaveBeenCalledOnce());
  });

  it("shows and hides the password", () => {
    render(<AuthScreen actions={actions()} onDone={vi.fn()} />);
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
  });

  it("sends a reset link from Forgot password", async () => {
    const a = actions();
    render(<AuthScreen actions={a} onDone={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Forgot password?" }));
    expect(screen.queryByLabelText("Password")).toBeNull();
    fill("a@b.co", null);
    fireEvent.click(screen.getByRole("button", { name: "Send link" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/reset link/);
    expect(a.forgot).toHaveBeenCalledWith("a@b.co");
  });

  it("sets a new password after a reset link", async () => {
    const a = actions(),
      onDone = vi.fn();
    render(<AuthScreen initialMode="reset" actions={a} onDone={onDone} />);
    expect(screen.queryByLabelText("Email")).toBeNull();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    fill(null, "newpassword");
    fireEvent.click(screen.getByRole("button", { name: "Save password" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
    expect(a.reset).toHaveBeenCalledWith("newpassword");
  });
});
