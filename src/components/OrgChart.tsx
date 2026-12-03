"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import dagre from "@dagrejs/dagre";
import "@xyflow/react/dist/style.css";
import type { OrgChartEdge, OrgChartPersonNode } from "@/lib/org-chart";
import { cn } from "@/lib/cn";

const NODE_WIDTH = 220;
const NODE_HEIGHT = 96;

type PersonNodeData = OrgChartPersonNode & { label?: string };

function PersonNode({ data }: NodeProps<Node<PersonNodeData>>) {
  return (
    <div className="relative">
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-border !bg-muted"
      />
      <Link
        href={`/personnel/${data.id}`}
        className={cn(
          "block w-[220px] rounded-md border bg-card px-3 py-2 text-left shadow-sm transition-colors",
          "hover:border-primary hover:bg-accent/40",
          data.isBattalionChief ? "border-primary/60" : "border-border"
        )}
      >
        <div className="truncate text-sm font-semibold text-card-foreground">{data.name}</div>
        <div className="mt-0.5 truncate text-xs text-muted-foreground">{data.rankLabel}</div>
        <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="truncate">{data.stationLabel}</span>
          <span className="shrink-0">{data.shiftLabel}</span>
        </div>
      </Link>
      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-border !bg-muted"
      />
    </div>
  );
}

const nodeTypes = { person: PersonNode };

function layoutGraph(
  people: OrgChartPersonNode[],
  links: OrgChartEdge[]
): { nodes: Node<PersonNodeData>[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: "TB", nodesep: 36, ranksep: 64, marginx: 24, marginy: 24 });

  for (const person of people) {
    g.setNode(person.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  }
  for (const link of links) {
    g.setEdge(link.parentId, link.childId);
  }

  dagre.layout(g);

  const nodes: Node<PersonNodeData>[] = people.map((person) => {
    const pos = g.node(person.id);
    return {
      id: person.id,
      type: "person",
      position: {
        x: (pos?.x ?? 0) - NODE_WIDTH / 2,
        y: (pos?.y ?? 0) - NODE_HEIGHT / 2,
      },
      data: person,
      draggable: false,
      connectable: false,
      selectable: true,
    };
  });

  const edges: Edge[] = links.map((link) => ({
    id: link.id,
    source: link.parentId,
    target: link.childId,
    type: "smoothstep",
    animated: false,
    style:
      link.kind === "battalion_chief"
        ? { stroke: "hsl(var(--muted-foreground))", strokeDasharray: "6 4", strokeWidth: 1.5 }
        : { stroke: "hsl(var(--border))", strokeWidth: 2 },
    markerEnd: {
      type: MarkerType.ArrowClosed,
      width: 16,
      height: 16,
      color:
        link.kind === "battalion_chief"
          ? "hsl(var(--muted-foreground))"
          : "hsl(var(--border))",
    },
  }));

  return { nodes, edges };
}

function OrgChartCanvas({
  people,
  links,
}: {
  people: OrgChartPersonNode[];
  links: OrgChartEdge[];
}) {
  const laidOut = useMemo(() => layoutGraph(people, links), [people, links]);
  const [nodes, setNodes, onNodesChange] = useNodesState(laidOut.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(laidOut.edges);
  const { fitView } = useReactFlow();

  useEffect(() => {
    setNodes(laidOut.nodes);
    setEdges(laidOut.edges);
    const id = requestAnimationFrame(() => {
      fitView({ padding: 0.12, duration: 200 });
    });
    return () => cancelAnimationFrame(id);
  }, [laidOut, setNodes, setEdges, fitView]);

  if (people.length === 0) {
    return (
      <div className="flex h-[70vh] items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground">
        No active personnel to display.
      </div>
    );
  }

  return (
    <div className="h-[70vh] overflow-hidden rounded-md border border-border bg-background">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        nodesDraggable={false}
        nodesConnectable={false}
        elementsSelectable
        panOnScroll
        zoomOnScroll
        fitView
        minZoom={0.2}
        maxZoom={1.75}
        proOptions={{ hideAttribution: true }}
        className="h-full w-full"
      >
        <Background gap={20} size={1} />
        <Controls showInteractive={false} />
        <MiniMap
          pannable
          zoomable
          className="!bg-card"
          nodeColor={() => "hsl(var(--primary))"}
        />
      </ReactFlow>
    </div>
  );
}

export function OrgChart({
  people,
  links,
}: {
  people: OrgChartPersonNode[];
  links: OrgChartEdge[];
}) {
  return (
    <ReactFlowProvider>
      <OrgChartCanvas people={people} links={links} />
    </ReactFlowProvider>
  );
}
