"use client";

export function LogoutButton() {
  return (
    <button
      className="btn-ghost focus-ring px-3 py-2 text-sm"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/";
      }}
    >
      Ieși
    </button>
  );
}
