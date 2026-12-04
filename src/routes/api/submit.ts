import { createFileRoute } from "@tanstack/react-router";
import { env } from "cloudflare:workers";

import {
  handleSubmission,
  methodNotAllowed,
  type SubmissionEnv,
} from "@/lib/submit";

export const Route = createFileRoute("/api/submit")({
  server: {
    handlers: {
      POST: ({ request }) => handleSubmission(request, env as SubmissionEnv),
      ANY: () => methodNotAllowed(),
    },
  },
});
