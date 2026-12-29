import { JOB, POWER } from '@/kernel/facts'

export type Part = 'cpu-epyc' | 'gpu-a100' | 'debug' | 'legacy'
/** 各分区的规格与单个作业的上限。max 是分钟，null 为不限；mem 是每个节点的内存，MB */
export const PARTS: { name: Part; max: number | null; cpus: number; gpus: number; mem: number }[] = [
  { name: 'cpu-epyc', max: 7 * 1440, cpus: 128, gpus: 0, mem: 512000 },
  { name: 'gpu-a100', max: 2 * 1440, cpus: 64, gpus: 8, mem: 1024000 },
  { name: 'debug', max: 30, cpus: 64, gpus: 1, mem: 256000 },
  { name: 'legacy', max: null, cpus: 32, gpus: 0, mem: 128000 },
]
export interface Job {
  id: number
  user: string
  name: string
  part: Part
  count: number
  cpus: number
  gpus: number
  /** 以下均为周一 00:00 起的分钟数 */
  submit: number
  start: number
  end: number
  nodes: string[]
}
export interface Node {
  name: string
  part: Part
  cpus: number
  gpus: number
  down?: boolean
}

const seq = (prefix: string, n: number, part: Part, cpus: number, gpus = 0): Node[] =>
  Array.from({ length: n }, (_, i) => ({ name: prefix + String(i + 1).padStart(3, '0'), part, cpus, gpus }))
export const NODES: Node[] = [
  ...seq('cpu-', 12, 'cpu-epyc', 128),
  ...seq('gpu-', 8, 'gpu-a100', 64, 8),
  ...seq('debug-', 1, 'debug', 64, 1),
  { name: 'legacy-mid-01', part: 'legacy', cpus: 32, gpus: 0 },
  { name: JOB.node, part: 'legacy', cpus: 32, gpus: 0 },
]
NODES[8].down = true

// 用户 作业名 节点数 每节点CPU 每节点GPU 小时，按提交先后排列。c 为 cpu-epyc，g 为 gpu-a100
const ROWS = `
c zhangym cesm_b1850 3 128 0 160
c liuhc_chem vasp_relax 2 64 0 42
g wujh llama7b_sft 2 32 8 47
c pb23020117 ising_L512 1 64 0 78
c xiaoyun gmx_mdrun 1 128 0 57
g sa25011032 gnn_qm9_r3 1 16 4 44
c bio_shen trinity_asm 1 96 0 72
g renzk diffusion_policy 1 32 8 47
c caolei_mech openfoam_cyl_re200 2 128 0 53
c pb24010208 stan_hier_v2 1 32 0 32
g hanxt sdxl_lora_ink 1 16 4 30
c liuhc_chem vasp_dos_k999 1 64 0 22
c gaojie_atm wrf_d03_0918 4 128 0 38
g pb23110056 resnet50_ft 1 16 1 36
g bio_shen alphafold_T1187 1 24 1 40
c qmb_deng dmrg_j1j2_w8 1 128 0 96
c weilin cp2k_aimd_h2o64 2 128 0 48
g wujh llama7b_dpo 2 32 8 47
c sa24020071 geant4_shower 1 96 0 35
c fengq phonopy_disp_017 1 64 0 26
g pb24110019 vit_b16_cifar 1 8 1 24
c luoyc lammps_shear_cu 2 64 0 43
g sunmeng nerf_statue 1 16 4 41
c pb23020117 ising_L1024 1 64 0 88
c astro_he gadget_zoom_m12 4 128 0 56
g renzk act_pickplace 1 32 8 45
c bio_shen star_align_b2 1 48 0 16
c liuhc_chem vasp_neb_img5 2 64 0 49
g hanxt unet_retina 1 16 4 38
c caolei_mech les_channel_re395 3 128 0 65
g sa25011032 schnet_md17 1 16 4 46
c weilin cp2k_neb_pt111 2 128 0 47
c zhaoxr orca_nmr_c60 1 64 0 39
g pb23160031 bert_cls_weibo 1 8 1 22
c qmb_deng tdvp_quench 1 128 0 62
c gaojie_atm hysplit_dust 1 32 0 9
g yanbw whisper_ft_minnan 1 16 8 46
c sa24030012 qe_scf_mos2 2 64 0 32
c pb24020155 nbody_plummer 1 64 0 29
g wujh qwen_rm_eval 1 32 8 47
c luoyc lammps_creep_600k 2 64 0 55
g xiaoyun gmx_fep_l14 1 16 8 40
c mengfan gatk_hc_chr7 1 48 0 21
c astro_he rockstar_halo 1 96 0 25
g sunmeng gsplat_lib 1 16 4 35
c liuhc_chem vasp_md_800k 2 128 0 58
g renzk pi0_ft_fold 1 32 8 47
c fengq shengbte_ge 1 128 0 42
c caolei_mech fluent_pipe_bend 1 64 0 25
g pb23110102 yolo_bikes 1 8 1 26
c zhaoxr gaussian_ts4_opt 1 32 0 51
g bio_shen esm2_embed 1 16 4 33
c sa24020071 pythia_dy_13tev 1 64 0 32
c weilin cp2k_md_nafion 2 128 0 44
g yanbw conformer_aishell 1 16 8 47
c zhangym cesm_hist_e02 3 128 0 127
c pb23010044 julia_ode_sweep 1 32 0 14
g hanxt controlnet_line 1 16 8 42
c mengfan bwa_mem2_wgs 1 64 0 20
c luoyc meep_ring_r5 1 64 0 36
g sa25011032 painn_oc20_s 1 32 8 47
c qmb_deng qmc_hubbard_u8 1 128 0 73
c sa24030012 siesta_band_gnr 1 32 0 23
g pb24110063 ppo_hopper 1 8 1 28
c gaojie_atm wrf_d03_0921 4 128 0 38
g wujh moe_router_ab 2 32 8 47
c fengq phonopy_disp_018 1 64 0 27
c pb23110087 hw2_omp_matmul 1 16 0 2
g sunmeng colmap_dongqu 1 16 2 19
c liuhc_chem vasp_wann90 1 64 0 30
c pb24020155 nbody_tree 1 64 0 34
g renzk bc_drawer_v4 1 16 4 39
c astro_he spectra_fit_z6 1 64 0 39
c pb23110087 hw2_pi_mpi 2 8 0 1
g pb23020140 pinn_burgers 1 8 1 21
c caolei_mech lbm_cavity_d3q19 1 128 0 46
g yanbw tts_vits_hakka 1 16 4 44
c bio_shen busco_check 1 32 0 8
c weilin cp2k_pbe0_sp 2 128 0 39
g xiaoyun gmx_fep_l15 1 16 8 40
c mengfan samtools_sort_wgs 1 32 0 4
c luoyc lammps_nve_test 1 32 0 9
g sa25011032 gemnet_eval 1 16 4 25
c zhaoxr orca_dlpno_dimer 1 128 0 52
g hanxt vae_stage1 1 16 8 45
c sa24020071 root_unfold 1 32 0 13
c sa24030012 qe_ph_mos2 2 64 0 58
g pb23160031 bge_embed_news 1 8 1 14
c caolei_mech foam_dam_break 1 64 0 31
g wujh qwen_ctx32k 2 32 8 47
c pb24010208 stan_hier_v3 1 32 0 35
c fengq shengbte_si 1 128 0 40
g bio_shen boltz_dimer_a 1 16 4 31
c qmb_deng ed_kagome_36 2 128 0 53
g renzk rollout_eval 1 16 4 17
c astro_he gadget_zoom_m11 4 128 0 56
g pb24110019 vit_s16_distill 1 8 1 30
c liuhc_chem vasp_bader 1 64 0 12
c gaojie_atm cmaq_o3_sep 2 128 0 32
g sunmeng gsplat_wujiao 1 16 4 34
c pb23020117 ising_wolff 1 64 0 44
g yanbw wav2vec_probe 1 8 2 20
c mengfan multiqc_all 1 16 0 3
c weilin plumed_metad 2 64 0 48
g pb23110056 effnet_leaf 1 8 1 27
c luoyc lammps_gb_sigma5 2 64 0 47
g sa25011032 mace_ft_water 1 16 8 46
c zhaoxr gaussian_ircmax 1 32 0 32
g hanxt sr_oldphoto 1 16 4 33
c caolei_mech les_channel_re590 3 128 0 73
g xiaoyun gmx_umb_w22 1 16 8 41
c pb23010044 sweep_fkpp 1 32 0 18
c sa24020071 delphes_ttbar 1 64 0 29
g wujh spec_decode_bench 1 32 8 30
c bio_shen blastp_nr_unk 1 96 0 35
c qmb_deng peps_d6 1 128 0 65
g renzk act_bimanual 1 32 8 45
c fengq elph_al 1 64 0 31
c zhangym cesm_hist_e03 3 128 0 127
`

const hash = (s: string) => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return h >>> 0
}
/** 一天里提交作业的钟点分布：白天和晚上多，凌晨少 */
const HOURS = [9.6, 10.4, 11.2, 13.9, 14.8, 15.7, 16.6, 17.5, 19.8, 20.9, 21.7, 22.6, 23.7]

const toMin = (s: string) => (Date.parse(s.replace(' ', 'T') + ':00+08:00') - Date.UTC(2026, 8, 20, 16)) / 60000
const wokeAt = toMin(POWER.wokeAt)

/** 全校其他人的作业：谁、什么时候交的、要多少、跑多久。何时开始由 simulate 排出来 */
function others(): Ask[] {
  const rows = ROWS.trim().split('\n').map((r) => r.split(' '))
  const nth = { c: 0, g: 0 }
  const list = rows.map(([p, user, name, count, cpus, gpus, hours]): Ask => {
    const h = hash(user + name)
    const k = nth[p as 'c' | 'g']++
    // CPU 作业从五天前排起，GPU 作业最长两天，从两天前排起
    const [first, perDay] = p === 'c' ? [-5, 8] : [-2, 8]
    const slot = HOURS[Math.floor(((k % perDay) * HOURS.length) / perDay)]
    const submit = (Math.floor(k / perDay) + first) * 1440 + slot * 60 + (h % 2400) / 60
    return { id: 0, user, name, part: p === 'g' ? 'gpu-a100' : 'cpu-epyc', count: +count, cpus: +cpus, gpus: +gpus, submit, run: +hours * 60 - (h % 130) - (h % 60) / 60 }
  })
  let id: number = JOB.id
  for (const j of [...list].sort((a, b) => a.submit - b.submit)) {
    id = Math.max(id + 1, idAt(j.submit) + (hash(j.name) % 5))
    j.id = id
  }
  return list
}
/** 作业号随时间增长 */
const idAt = (submit: number) => JOB.id + Math.floor((submit - wokeAt) * 0.0737)

/** 交上来的一份申请。own 是玩家自己的 */
export interface Ask {
  id: number
  user: string
  name: string
  part: Part
  count: number
  cpus: number
  gpus: number
  submit: number
  /** 放着跑要多少分钟 */
  run: number
  cancelAt?: number
  own?: boolean
}
/** 每个本科生同时能占的核和卡；debug 每人一个作业 */
export const LIMIT = { cpus: 64, gpus: 2, debug: 1, submit: 20 } as const
export type Block = 'QOSMaxCpuPerUserLimit' | 'QOSMaxGRESPerUser' | 'QOSMaxJobsPerUserLimit'
/** 自己的作业是不是被自己的上限挡着 */
export function blocked(j: Pick<Job, 'part' | 'count' | 'cpus' | 'gpus'>, on: Pick<Job, 'part' | 'count' | 'cpus' | 'gpus'>[]): Block | null {
  const sum = (f: (x: typeof j) => number) => on.reduce((s, x) => s + f(x), f(j))
  if (j.part === 'debug' && on.some((x) => x.part === 'debug')) return 'QOSMaxJobsPerUserLimit'
  if (sum((x) => x.cpus * x.count) > LIMIT.cpus) return 'QOSMaxCpuPerUserLimit'
  if (sum((x) => x.gpus * x.count) > LIMIT.gpus) return 'QOSMaxGRESPerUser'
  return null
}

/** 先来先服务，放得下的小作业可以插空。后交的只影响交之后的事，所以加一个作业不会改写过去 */
function simulate(asks: Ask[]): Job[] {
  const queue = asks.map((a): Job & Ask => ({ ...a, start: Infinity, end: Infinity, nodes: [] })).sort((a, b) => a.submit - b.submit || a.id - b.id)
  const free = new Map(NODES.filter((n) => !n.down).map((n) => [n.name, { ...n }]))
  const events = new Set(queue.flatMap((j) => (j.cancelAt === undefined ? [j.submit] : [j.submit, j.cancelAt])))
  const on: (Job & Ask)[] = []
  let waiting = queue
  while (events.size) {
    const now = Math.min(...events)
    events.delete(now)
    for (const j of on.filter((r) => r.end <= now)) {
      on.splice(on.indexOf(j), 1)
      for (const n of j.nodes) {
        const f = free.get(n)!
        f.cpus += j.cpus
        f.gpus += j.gpus
      }
    }
    waiting = waiting.filter((j) => j.start === Infinity && !(j.cancelAt !== undefined && j.cancelAt <= now))
    for (const j of waiting) {
      if (j.submit > now) break
      if (j.own && blocked(j, on.filter((x) => x.own))) continue
      const fit = [...free.values()].filter((n) => n.part === j.part && n.cpus >= j.cpus && n.gpus >= j.gpus).slice(0, j.count)
      if (fit.length < j.count) continue
      for (const f of fit) {
        f.cpus -= j.cpus
        f.gpus -= j.gpus
      }
      j.start = now + (now === j.submit && !j.own ? (hash(j.name) % 40) / 600 : 0)
      j.end = Math.min(j.start + j.run, j.cancelAt ?? Infinity)
      j.nodes = fit.map((f) => f.name)
      on.push(j)
      events.add(j.end)
    }
  }
  return queue
}

/** 剧情里两种结局都在这一刻撤掉或跑完 184209 */
const LEGACY: Job[] = [
  { id: 185102, user: 'hjchen', name: 'mom6_spinup', part: 'legacy', count: 1, cpus: 24, gpus: 0, submit: toMin('2026-09-11 15:42') + 0.4, start: toMin('2026-09-11 15:42') + 0.5, end: Infinity, nodes: ['legacy-mid-01'] },
  { id: JOB.id, user: JOB.user, name: JOB.name, part: JOB.partition, count: 1, cpus: 4, gpus: 0, submit: wokeAt, start: wokeAt, end: Infinity, nodes: [JOB.node] },
  { id: 185877, user: 'pengsy', name: 'f77_regress', part: 'legacy', count: 1, cpus: 8, gpus: 0, submit: toMin('2026-09-18 10:05') + 0.2, start: toMin('2026-09-18 10:05') + 0.3, end: Infinity, nodes: ['legacy-mid-01'] },
]
let OTHERS: Ask[] | undefined
let memo: { key: string; list: Job[] } | undefined
/** 全部作业排完之后的样子。own 是玩家交过的 */
export function schedule(own: Ask[] = []): Job[] {
  const key = JSON.stringify(own)
  if (memo?.key !== key) memo = { key, list: [...simulate([...(OTHERS ??= others()), ...own]), ...LEGACY] }
  return memo.list
}
/** 在 submit 这一刻交一个新作业，会拿到几号 */
export function nextId(submit: number, own: { id: number }[]) {
  const used = new Set([...(OTHERS ??= others()), ...own].map((j) => j.id))
  let id = Math.max(idAt(submit), ...OTHERS.filter((j) => j.submit <= submit).map((j) => j.id), ...own.map((j) => j.id)) + 1
  while (used.has(id)) id++
  return id
}

export const running = (j: Job, now: number) => j.start <= now
/** 某一刻还在队列里的。over 表示 184209 已经结束 */
export function queueAt(now: number, over: boolean, own?: Ask[]): Job[] {
  return schedule(own).filter((j) => j.submit <= now && now < j.end && !((j as Job & Ask).cancelAt! <= now) && !(over && j.id === JOB.id)).sort(
    (a, b) => a.part.localeCompare(b.part) || Number(running(b, now)) - Number(running(a, now)) || b.id - a.id,
  )
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Slurm 的 D-HH:MM:SS */
export function elapsed(j: Job, now: number) {
  const s = Math.floor((now - j.start) * 60)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  const tail = `${pad(m)}:${pad(s % 60)}`
  return d ? `${d}-${pad(h)}:${tail}` : h ? `${pad(h)}:${tail}` : `${m}:${pad(s % 60)}`
}
export function stamp(min: number) {
  const d = new Date(Date.UTC(2026, 8, 21) + Math.floor(min * 60) * 1000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}
/** cpu-[003-005,007] */
export function nodeList(names: string[]) {
  if (names.length < 2) return names.join('')
  const nums = names.map((n) => Number(n.slice(-3))).sort((a, b) => a - b)
  const runs: number[][] = []
  for (const n of nums) {
    const r = runs.at(-1)
    if (r && r[r.length - 1] === n - 1) r.push(n)
    else runs.push([n])
  }
  const z = (n: number) => String(n).padStart(3, '0')
  return `${names[0].slice(0, -3)}[${runs.map((r) => (r.length > 1 ? `${z(r[0])}-${z(r[r.length - 1])}` : z(r[0]))).join(',')}]`
}
/** 排队原因：被自己的上限挡着的先说，分区里排第一的在等资源，其余在等前面的作业 */
export function reason(j: Job, jobs: Job[], now: number) {
  const limit = (j as Job & Ask).own && blocked(j, jobs.filter((x) => (x as Job & Ask).own && running(x, now)))
  if (limit) return `(${limit})`
  const first = jobs.filter((x) => x.part === j.part && !running(x, now)).reduce((a, b) => (a.id < b.id ? a : b))
  return j.id === first.id ? '(Resources)' : '(Priority)'
}
export function usage(n: Node, jobs: Job[], now: number) {
  const on = jobs.filter((j) => running(j, now) && j.nodes.includes(n.name))
  const cpus = on.reduce((s, j) => s + j.cpus, 0)
  const gpus = on.reduce((s, j) => s + j.gpus, 0)
  const state = n.down ? 'drained' : !cpus ? 'idle' : cpus >= n.cpus ? 'allocated' : 'mixed'
  return { cpus, gpus, state }
}
