import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import PointDetail from "./pages/PointDetail";
import ReportIncident from "./pages/ReportIncident";
import Management from "./pages/Management";
import TrackIncident from "./pages/TrackIncident";

function Router() {
  return <Switch>
    <Route path="/" component={Home} />
    <Route path="/pontos" component={Home} />
    <Route path="/pontos/:id" component={PointDetail} />
    <Route path="/comunicar" component={ReportIncident} />
    <Route path="/acompanhar" component={TrackIncident} />
    <Route path="/login" component={Management} />
    <Route path="/gestao" component={Management} />
    <Route path="/404" component={NotFound} />
    <Route component={NotFound} />
  </Switch>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="light"><TooltipProvider><Toaster /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
