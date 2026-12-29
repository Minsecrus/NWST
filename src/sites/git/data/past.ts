import { parse } from '../threads'
import nwlug from './nwlug.txt?raw'
import students from './students.txt?raw'
import week from './week.txt?raw'

/** 玩家坐到电脑前之前，各仓库里已经有的议题和合并请求；week 是这一周里会陆续出现的 */
export const PAST = parse([nwlug, students, week].join('\n'))
