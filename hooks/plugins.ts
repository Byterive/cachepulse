// Structural copies of the parts of the host's context breakdown this reads.
type McpTool = { name: string; serverName: string; tokens: number; isLoaded: boolean }
type Skill = { name: string; source: string; pluginName?: string; tokens: number }
type Agent = { agentType: string; source: string; tokens: number }
export type Breakdown = {
  mcpTools?: readonly McpTool[]
  skills?: { skillFrontmatter: readonly Skill[] }
  agents?: readonly Agent[]
}

/** `tokens` counts only what is in the window now: a tool schema the host loads on demand (`notLoaded`) adds nothing until searched for. */
export type Group = { name: string; tokens: number; count: number; notLoaded: number; plugin?: string }

/** What each plugin's skills and each MCP server's tool schemas add to the context: estimates from the host, names and counts only. */
export type Grouped = { plugins: Group[]; servers: Group[]; otherTokens: number }

function add(map: Map<string, Group>, name: string, tokens: number, loaded: boolean): void {
  const g = map.get(name) ?? { name, tokens: 0, count: 0, notLoaded: 0 }
  if (loaded) g.tokens += tokens
  else g.notLoaded += 1
  g.count += 1
  map.set(name, g)
}

/** The plugin behind a server named `plugin_<plugin>_<server>` (observed on Claude Code 2.1.336); inferred from the name, so null for any other name. */
export function pluginOfServer(server: string): string | null {
  const m = /^plugin_([^_]+)_.+$/.exec(server)

  return m === null ? null : m[1] ?? null
}

const bySize = (a: Group, b: Group): number => b.tokens - a.tokens || a.name.localeCompare(b.name)

/** Skills group by their providing plugin, MCP tools by server; everything else (built-in, user, agents) is one lump. */
export function groupCost(b: Breakdown | undefined): Grouped {
  const plugins = new Map<string, Group>()
  const servers = new Map<string, Group>()
  let otherTokens = 0
  for (const s of b?.skills?.skillFrontmatter ?? []) {
    if (s.pluginName === undefined) otherTokens += s.tokens
    else add(plugins, s.pluginName, s.tokens, true)
  }
  for (const t of b?.mcpTools ?? []) add(servers, t.serverName, t.tokens, t.isLoaded)
  for (const g of servers.values()) {
    const plugin = pluginOfServer(g.name)
    if (plugin !== null) g.plugin = plugin
  }
  for (const a of b?.agents ?? []) otherTokens += a.tokens

  return { plugins: [...plugins.values()].sort(bySize), servers: [...servers.values()].sort(bySize), otherTokens }
}

/** What CachePulse saw the model call this session: MCP servers (by their name in the context) and skills (`plugin:skill`). */
export type Seen = { servers: ReadonlySet<string>; skills: ReadonlySet<string> }

type ToolChunk = { kind: string; index?: number; name?: string; json?: string }

/** `mcp__<server>__<tool>` gives the server; anything else is null. */
export function serverOfTool(name: string): string | null {
  const m = /^mcp__(.+?)__.+$/.exec(name)

  return m === null ? null : m[1] ?? null
}

/**
 * Watches the model's tool-call chunks. Keeps only names: an MCP server from a
 * tool's name, and the `skill` field of a Skill call (found in its arguments,
 * which are never kept). A call it did not see is "not seen", never "unused".
 */
export function tracker() {
  const servers = new Set<string>()
  const skills = new Set<string>()
  const skillCalls = new Map<number, string>()

  return {
    note(c: ToolChunk): void {
      if (c.kind === 'tool' && typeof c.name === 'string') {
        const server = serverOfTool(c.name)
        if (server !== null) servers.add(server)
        if (c.name === 'Skill' && typeof c.index === 'number') skillCalls.set(c.index, '')
      } else if (c.kind === 'input' && typeof c.index === 'number' && typeof c.json === 'string') {
        const held = skillCalls.get(c.index)
        if (held === undefined) return
        const text = held + c.json
        skillCalls.set(c.index, text)
        const m = /"skill"\s*:\s*"([^"]+)"/.exec(text)
        if (m?.[1] !== undefined) skills.add(m[1])
      }
    },
    seen: (): Seen => ({ servers, skills }),
    reset(): void {
      servers.clear()
      skills.clear()
      skillCalls.clear()
    },
  }
}

export type Row = { name: string; tokens: number; deferred: number; used: boolean }

/** A plugin's skills and the loaded schemas of its servers are one row; other servers (claude.ai, loose) are their own rows. Largest first. */
export function pluginRows(b: Breakdown | undefined, seen: Seen): Row[] {
  const rows = new Map<string, Row>()
  const row = (name: string): Row => {
    const r = rows.get(name) ?? { name, tokens: 0, deferred: 0, used: false }
    rows.set(name, r)

    return r
  }
  const owner = new Map<string, string>()
  for (const s of b?.skills?.skillFrontmatter ?? []) {
    if (s.pluginName === undefined) continue
    owner.set(s.name, s.pluginName)
    const r = row(s.pluginName)
    r.tokens += s.tokens
    if (seen.skills.has(s.name)) r.used = true
  }
  for (const used of seen.skills) {
    const plugin = owner.get(used) ?? used.split(':')[0]
    if (plugin !== undefined && rows.has(plugin) && !owner.has(used)) row(plugin).used = true
  }
  for (const g of groupCost({ mcpTools: b?.mcpTools }).servers) {
    const r = row(g.plugin ?? g.name)
    r.tokens += g.tokens
    r.deferred += g.notLoaded
    if (seen.servers.has(g.name)) r.used = true
  }

  return [...rows.values()].sort((a, c) => c.tokens - a.tokens || a.name.localeCompare(c.name))
}
