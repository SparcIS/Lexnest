import type { Metadata } from "next";
import GrammarCheck from "@/components/GrammarCheck";

export const metadata: Metadata = {
  title: "Grammar Check — Lexiq",
};

// A Server Component that renders the interactive (client) grammar checker.
export default function GrammarPage() {
  return <GrammarCheck />;
}
