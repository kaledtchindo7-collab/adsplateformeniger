import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

export const passwordLogin = createServerFn({ method: "POST" })
  .inputValidator((input) => z.object({
    email: z.string().trim().email().max(200),
    password: z.string().min(1).max(72),
  }).parse(input))
  .handler(async ({ data }) => {
    const { performPasswordLogin } = await import("./login.server");
    return performPasswordLogin(data);
  });