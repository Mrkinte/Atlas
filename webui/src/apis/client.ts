import createClient from "openapi-fetch";
import type { paths } from "@/apis/schema";
import { API_BASE } from "@/utils/basePath.ts";

export const client = createClient<paths>({ baseUrl: API_BASE });
