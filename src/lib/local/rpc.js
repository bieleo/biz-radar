import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getRequest } from "@tanstack/react-start/server";
import { localServerClient } from "./client.server";
const input = z.object({
  entity: z.enum(["Candidate", "Activity", "Audit", "Enrichment", "Proposal"]),
  action: z.enum(["get","list","filter","count","aggregate","create","update","delete"]),
  args: z.array(z.unknown()).max(2)
});
export const localEntityRpc = createServerFn({method:"POST"}).validator(input).handler(async ({data}) => {
  const client = localServerClient(getRequest());
  return client.entities[data.entity][data.action](...data.args);
});
