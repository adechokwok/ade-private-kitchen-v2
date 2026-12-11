import { redirect } from "next/navigation";
import ChefWorkbench from "../components/chef-workbench";
import { getChefSession, isChefPasswordRequired } from "../chef-auth";

export const dynamic = "force-dynamic";

export default async function ChefPage() {
  if (!(await getChefSession())) redirect("/chef/login?returnTo=/chef");
  return <ChefWorkbench chefUser="阿德" showChefLogout={isChefPasswordRequired()} />;
}
