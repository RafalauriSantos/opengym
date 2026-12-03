import { me } from "../_lib/identity";

export const dynamic = "force-dynamic";

export const GET = (request: Request) => me(request);
