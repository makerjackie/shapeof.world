/**
 * On-screen copy in Chinese, the source language. Every string goes through tx() at
 * render time; English lives in src/i18n/experience-en-overrides/fusion-tokamak.json.
 * Draft copy for the scaffold: the look pass rewrites it.
 */
import type { SceneId } from './scenes'

export type SceneCopy = { label: string; title: string; line: string; note: string }

export const SCENE_COPY: Record<SceneId, SceneCopy> = {
  helix: {
    label: '螺旋',
    title: '一个粒子在匀强磁场里',
    line: '洛伦兹力只改方向、不改快慢：垂直于磁场的那部分速度画圆，沿着磁场的那部分不变，合起来是一条螺旋线。',
    note: '数字取自人教版选必二第一章第 3 节例题：质量 1.67×10⁻²⁷ kg，电荷量 1.6×10⁻¹⁹ C，速度 5×10⁵ m/s，磁场 0.2 T。',
  },
  mirror: {
    label: '磁镜',
    title: '直的磁瓶，两头会漏',
    line: '两头的磁场强，粒子跑过去会被推回来；可是速度太贴着磁场方向的粒子挡不住，会从两头漏出去。',
    note: '傍轴近似的磁场，两头和中间的磁场之比是 4，1 keV 的质子。',
  },
  torus: {
    label: '弯成环',
    title: '弯成环，粒子会漂走',
    line: '环的外侧磁场弱、内侧强，粒子转一圈，外半圈的半径大、内半圈的小，圆心就一点点挪开：离子往上漂，电子往下漂。',
    note: '示意尺寸：环的半径 1 m，磁场 0.1 T，能量都是 1 keV 的质子和电子。电子的回旋半径不到 1 毫米，画面里看不出它的螺旋。',
  },
  tokamak: {
    label: '拧起来',
    title: '把磁力线拧起来，就关住了',
    line: '加上绕着截面转的磁场，磁力线就拧成了麻花。粒子一会儿在上面、一会儿在下面，往上漂和往下漂互相抵消。',
    note: 'ITER 尺寸的解析磁场，不是真实的平衡位形：大半径 6.2 m，小半径 2 m，磁场 5.3 T，3.5 MeV 的 α 粒子。回旋半径和香蕉宽度都按真实比例，没有放大。',
  },
}

export const UI = {
  title: '人造太阳',
  question: '一亿度的火球，用什么装？',
  play: '播放',
  pause: '暂停',
  resetView: '复位视角',
  relaunch: '重新发射',
  scenes: '场景',
  readouts: '读数',
  slowdown: '时间放慢',
  simTime: '模拟时间',
  angle: '速度和磁场的夹角',
  pitchRatio: '沿磁场的速度占比 v∥/v',
  radius: '回旋半径',
  period: '回旋周期',
  pitchLength: '螺距',
  lossCone: '损失锥半角',
  verdict: '预测',
  reflects: '会被反射回来',
  leaks: '会从两头漏出去',
  status: '状态',
  inside: '还在里面',
  escaped: '漏出去了',
  wall: '撞到壁上了',
  ionDrift: '离子往上漂',
  electronDrift: '电子往下漂',
  safetyFactor: '安全因子 q',
  trapBoundary: '俘获和通行的分界 v∥/v',
  trapped: '俘获：香蕉轨道',
  passing: '通行：绕环一圈圈跑',
  bananaWidth: '香蕉宽度（估算）',
  bounce: '反弹周期（理论）',
  ion: '离子',
  electron: '电子',
  alpha: 'α 粒子',
  centre: '导向中心',
  speed: '速度',
  field: '磁感应强度',
  mirrorRatio: '镜比',
  orbit: '这条轨道',
  hint: '拖动旋转 · 滚动或双指缩放 · 数字键 1 到 4 切换场景',
  pseudo: '粒子轨迹为实时计算；颜色是区分用的伪彩',
  failed: '三维画面未能启动，请重新载入或开启浏览器硬件加速。',
} as const
