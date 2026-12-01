import { createFileRoute } from "@tanstack/react-router";
import { LOCAL_MODE } from "@/lib/local/mode";
import { ManagementPage } from "@/components/management/ManagementPage";

export const Route=createFileRoute("/_authed/gestion/$module")({
  component: Page,
});
function Page(){
  const {module}=Route.useParams();
  if(!LOCAL_MODE)return <p className="panel p-5">Administración local no disponible en este entorno.</p>;
  return <ManagementPage key={module} module={module}/>;
}
