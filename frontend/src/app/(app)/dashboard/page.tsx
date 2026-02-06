"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  LayoutDashboard,
  Search,
  Lightbulb,
  FileText,
  Film,
  Upload,
  TrendingUp,
  ArrowRight,
} from "lucide-react";
import { researchApi, ideasApi, scriptsApi, assemblyApi } from "@/lib/api";
import { formatDate } from "@/lib/utils";

interface Stats {
  totalVideos: number;
  ideasInProgress: number;
  scriptsCreated: number;
  readyToPublish: number;
}

interface ActivityItem {
  id: string;
  label: string;
  timestamp: string;
  icon: React.ReactNode;
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats>({
    totalVideos: 0,
    ideasInProgress: 0,
    scriptsCreated: 0,
    readyToPublish: 0,
  });
  const [recentActivity, setRecentActivity] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [videosRes, ideasRes, scriptsRes, assemblyRes] =
          await Promise.allSettled([
            researchApi.listVideos({ page: 1, page_size: 1 }),
            ideasApi.list({ page: 1, page_size: 5 }),
            scriptsApi.list({ page: 1 }),
            assemblyApi.list(),
          ]);

        const totalVideos =
          videosRes.status === "fulfilled"
            ? videosRes.value.data.total ?? videosRes.value.data.items?.length ?? 0
            : 0;

        const ideasData =
          ideasRes.status === "fulfilled" ? ideasRes.value.data : null;
        const ideasInProgress = ideasData?.total ?? ideasData?.items?.length ?? 0;

        const scriptsData =
          scriptsRes.status === "fulfilled" ? scriptsRes.value.data : null;
        const scriptsCreated =
          scriptsData?.total ?? scriptsData?.items?.length ?? 0;

        const assemblyData =
          assemblyRes.status === "fulfilled" ? assemblyRes.value.data : null;
        const assemblyItems: any[] = Array.isArray(assemblyData)
          ? assemblyData
          : assemblyData?.items ?? [];
        const readyToPublish = assemblyItems.filter(
          (p: any) => p.status === "completed"
        ).length;

        setStats({
          totalVideos,
          ideasInProgress,
          scriptsCreated,
          readyToPublish,
        });

        // Build recent activity from ideas
        const activities: ActivityItem[] = [];
        const ideasItems: any[] = Array.isArray(ideasData)
          ? ideasData
          : ideasData?.items ?? [];
        ideasItems.slice(0, 5).forEach((idea: any) => {
          activities.push({
            id: `idea-${idea.id}`,
            label: `Idea: ${idea.title || idea.angle || "Untitled"}`,
            timestamp: idea.updated_at || idea.created_at || "",
            icon: <Lightbulb className="h-4 w-4 text-yellow-400" />,
          });
        });

        const scriptsItems: any[] = Array.isArray(scriptsData)
          ? scriptsData
          : scriptsData?.items ?? [];
        scriptsItems.slice(0, 3).forEach((script: any) => {
          activities.push({
            id: `script-${script.id}`,
            label: `Script #${script.id}${script.status ? ` (${script.status})` : ""}`,
            timestamp: script.updated_at || script.created_at || "",
            icon: <FileText className="h-4 w-4 text-blue-400" />,
          });
        });

        activities.sort(
          (a, b) =>
            new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
        );
        setRecentActivity(activities.slice(0, 8));
      } catch {
        // Stats remain at defaults
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, []);

  const statCards = [
    {
      label: "Videos Researched",
      value: stats.totalVideos,
      icon: Search,
      color: "text-cyan-400",
      bg: "bg-cyan-400/10",
    },
    {
      label: "Ideas in Progress",
      value: stats.ideasInProgress,
      icon: Lightbulb,
      color: "text-yellow-400",
      bg: "bg-yellow-400/10",
    },
    {
      label: "Scripts Created",
      value: stats.scriptsCreated,
      icon: FileText,
      color: "text-blue-400",
      bg: "bg-blue-400/10",
    },
    {
      label: "Ready to Publish",
      value: stats.readyToPublish,
      icon: Upload,
      color: "text-green-400",
      bg: "bg-green-400/10",
    },
  ];

  const quickActions = [
    {
      label: "New Research",
      href: "/research",
      icon: Search,
      description: "Find trending Douyin content",
    },
    {
      label: "Create Idea",
      href: "/ideas",
      icon: Lightbulb,
      description: "Start a new content idea",
    },
    {
      label: "Write Script",
      href: "/scripts",
      icon: FileText,
      description: "Draft a video script",
    },
  ];

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3">
          <LayoutDashboard className="h-6 w-6 text-pink-400" />
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
        </div>
        <p className="mt-1 text-sm text-gray-500">
          Here&apos;s your content pipeline overview.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-gray-800 bg-gray-900 p-5"
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-medium text-gray-400">{card.label}</p>
              <div className={`rounded-lg p-2 ${card.bg}`}>
                <card.icon className={`h-4 w-4 ${card.color}`} />
              </div>
            </div>
            <div className="mt-3">
              {loading ? (
                <div className="h-8 w-16 animate-pulse rounded bg-gray-800" />
              ) : (
                <p className="text-3xl font-bold text-white">{card.value}</p>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Quick Actions */}
        <div className="lg:col-span-1">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
            <TrendingUp className="h-5 w-5 text-pink-400" />
            Quick Actions
          </h2>
          <div className="space-y-3">
            {quickActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="group flex items-center gap-4 rounded-xl border border-gray-800 bg-gray-900 p-4 transition-colors hover:border-gray-700 hover:bg-gray-800/80"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gray-800 transition-colors group-hover:bg-pink-500/10">
                  <action.icon className="h-5 w-5 text-gray-400 transition-colors group-hover:text-pink-400" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-white">{action.label}</p>
                  <p className="text-xs text-gray-500">{action.description}</p>
                </div>
                <ArrowRight className="h-4 w-4 text-gray-600 transition-colors group-hover:text-gray-400" />
              </Link>
            ))}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="lg:col-span-2">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
            <Film className="h-5 w-5 text-pink-400" />
            Recent Activity
          </h2>
          <div className="rounded-xl border border-gray-800 bg-gray-900">
            {loading ? (
              <div className="space-y-3 p-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="h-8 w-8 animate-pulse rounded-lg bg-gray-800" />
                    <div className="flex-1 space-y-1.5">
                      <div className="h-3.5 w-3/4 animate-pulse rounded bg-gray-800" />
                      <div className="h-3 w-1/3 animate-pulse rounded bg-gray-800" />
                    </div>
                  </div>
                ))}
              </div>
            ) : recentActivity.length === 0 ? (
              <div className="flex flex-col items-center py-12 text-center">
                <Film className="mb-3 h-8 w-8 text-gray-700" />
                <p className="text-sm text-gray-500">No recent activity yet.</p>
                <p className="mt-1 text-xs text-gray-600">
                  Start by researching Douyin videos or creating an idea.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-gray-800">
                {recentActivity.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center gap-3 px-4 py-3"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gray-800">
                      {item.icon}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-gray-200">
                        {item.label}
                      </p>
                      {item.timestamp && (
                        <p className="text-xs text-gray-500">
                          {formatDate(item.timestamp)}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
