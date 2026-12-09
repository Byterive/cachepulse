import type { EngineInterface } from 'claude-code'

import { dividerLine } from './chips'
import { formatTokens } from './meter'
import type { Row } from './plugins'
import { COOL, GOOD, theme } from './style'

type Parts = Pick<ReturnType<EngineInterface['ui']['resolve']>, 'Box' | 'Text'>

/** Rows shown before "+N more". */
export const PLUGIN_ROWS = 8

/**
 * Plugins and MCP servers with the tokens they add to the context now (Claude
 * Code's estimates), and whether CachePulse saw the model use them. Null with nothing to list.
 */
export function pluginSection({ Box, Text }: Parts, rows: readonly Row[], columns: number) {
  if (rows.length === 0) return null
  const nameW = Math.max(12, Math.min(28, columns - 24))
  const cell = (width: number, text: string, color: string) => (
    <Box width={width}>
      <Text color={color}>{text}</Text>
    </Box>
  )
  const shown = rows.slice(0, PLUGIN_ROWS)

  return (
    <Box flexDirection="column">
      {dividerLine({ Box, Text }, columns, 'd-plugins')}
      <Text bold color={COOL}>Plugins and MCP servers (estimated)</Text>
      <Box gap={1}>
        {cell(nameW, 'Name', theme.dim)}
        {cell(7, 'Tokens', theme.dim)}
        {cell(10, 'Used', theme.dim)}
      </Box>
      {shown.map(r => (
        <Box key={`pl-${r.name}`} gap={1}>
          {cell(nameW, r.name, theme.text)}
          {cell(7, formatTokens(r.tokens), theme.dim)}
          {cell(10, r.used ? 'seen' : 'not seen', r.used ? GOOD : theme.dim)}
        </Box>
      ))}
      {rows.length > shown.length ? <Text color={theme.dim}>{`+${rows.length - shown.length} more`}</Text> : null}
      <Text color={theme.dim}>Claude Code's estimates of what is in the context now. Tool schemas it defers add 0 until searched for.</Text>
      <Text color={theme.dim}>Seen = CachePulse watched a call this session; not seen is not unused. A server counts under a plugin when its name says so. Plugins that add only agents, hooks or commands are not listed. Turning one off changes what is sent, so the next request may rewrite the cache.</Text>
    </Box>
  )
}
