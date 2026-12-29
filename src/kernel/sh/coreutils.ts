import type { Cmd } from './types'
import { awkCmds } from './awk'
import { build } from './build'
import { extra } from './extra'
import { files } from './files'
import { gpg } from './gpg'
import { man } from './man'
import { net } from './net'
import { proc } from './proc'
import { sys } from './sys'
import { text } from './text'

/** 所有机器都有的命令。站点可以用 ShellOpts.cmds 追加或覆盖，用 allow 限制 */
export const coreutils: Record<string, Cmd> = { ...files, ...text, ...extra, ...awkCmds, ...sys, ...proc, ...man, ...net, ...gpg, ...build }
