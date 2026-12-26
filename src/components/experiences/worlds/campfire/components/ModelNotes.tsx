import { Explain } from '~/components/experiences/world-ui'
import { useExperienceI18n } from '~/i18n/experience'

export function ModelNotes({ gpu, onClose }: { gpu: boolean; onClose(): void }) {
  const tx = useExperienceI18n()
  return <Explain title={tx('模型与读数')} closeLabel={tx('关闭')} onClose={onClose}>
      <p>{tx('温度、燃料、烟炱、速度来自网格插值；木柴内部没有气体读数。')}</p>
      <p>{tx('可用空气 = 1 − 燃料 − 产物与惰性气体。乘23.2%可估算氧质量分数，不是独立求解的氧浓度。')}</p>
      <p>{tx('放热图是燃烧升温率K/s，不是温度或整团火的kW；气体还会辐射、混合冷却。')}</p>
      <p>{tx('蓝光是放热驱动的近似，未逐个求解CH*、C₂*、OH或CO₂。颜色、亮度经过相机处理。')}</p>
      <p>{tx('剖面读原始场；实景叠加整条视线的光和细节噪声。两种颜色不能逐像素等同。')}</p>
      <p>{tx('固定木柴表面供气，未算木柴传热、消耗、水或分子扩散，不能作灭火或微重力预测。')}</p>
      <p>{tx(gpu ? '精细网格采用 WebGPU，涡量取自压力投影前的速度场。' : '浏览器逐格计算燃料、空气、烟炱与热流。涡量取自压力投影后的速度场。网格越粗，小火舌混合得越快。')}</p>
      <p>{tx('分享会保留实验条件和观察位置。打开链接后，浏览器会重新计算火焰和读数。')}</p>
      <a href="https://github.com/Leonxlnx/procedural-fire/tree/95ab0a9003e20f1b0a5556ac14b401dfa0a37596" target="_blank" rel="noreferrer">Leon Lin · procedural-fire · MIT</a>
    </Explain>
}
