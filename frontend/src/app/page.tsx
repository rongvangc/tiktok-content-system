import { redirect } from "next/navigation";

export default function Home() {
  redirect("/dashboard");
}

// Note: Auth is bypassed for local development
// The app always runs as authenticated with a default user
