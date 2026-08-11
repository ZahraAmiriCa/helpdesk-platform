import { Bot } from "lucide-react";
import { type Ticket } from "core/constants/ticket.ts";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

interface AiActivityProps {
  ticket: Ticket;
}

export default function AiActivity({ ticket }: AiActivityProps) {
  const aiToolsUsed = ticket.aiToolsUsed ?? [];
  if (aiToolsUsed.length === 0) return null;

  return (
    <Card className="border-chart-3/25 bg-chart-3/5">
      <CardContent className="pt-6">
        <div className="flex items-start gap-2.5">
          <div className="h-6 w-6 rounded-md bg-chart-3/15 flex items-center justify-center shrink-0 mt-0.5">
            <Bot className="h-3.5 w-3.5 text-chart-3" />
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">AI Activity</p>
            <div className="flex flex-wrap gap-1.5">
              {aiToolsUsed.map((tool) => (
                <Badge key={tool} variant="outline">
                  {tool}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
