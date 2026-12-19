# 热力学势、麦克斯韦关系与相平衡

## 选取自然变量

对只做体积功的单组分简单系统，内能的自然变量为 $S,V,N$。勒让德变换用温度替换熵，用压强替换体积，分别得到焓、亥姆霍兹自由能和吉布斯自由能
$$\begin{aligned}dU&=T\,dS-p\,dV+\mu\,dN,\\ dH&=T\,dS+V\,dp+\mu\,dN,&H&=U+pV,\\ dF&=-S\,dT-p\,dV+\mu\,dN,&F&=U-TS,\\ dG&=-S\,dT+V\,dp+\mu\,dN,&G&=H-TS.\end{aligned}$$
固定粒子数时，恒温恒容下平衡态使 $F$ 最小，恒温恒压下使 $G$ 最小。理想气体可逆等温膨胀时，$-\Delta F=\int p\,dV$ 给出可得的最大功。

## 交叉偏导与吉布斯杜亥姆关系

在光滑单相区固定 $N$，对四个势交换求导次序，得到麦克斯韦关系
$$\begin{aligned}(\partial_V T)_S&=-(\partial_S p)_V,&(\partial_p T)_S&=(\partial_S V)_p,\\ (\partial_V S)_T&=(\partial_T p)_V,&(\partial_p S)_T&=-(\partial_T V)_p.\end{aligned}$$
例如由第三式得 $(\partial_V U)_T=T(\partial_T p)_V-p$。代入 $p=Nk_BT/V$，右端为零，说明理想气体内能在定温下与体积无关。

忽略表面贡献时，广延性给出 $U=TS-pV+\mu N$。微分后与基本式相减，得 $S\,dT-V\,dp+N\,d\mu=0$。因此同一相内的 $T,p,\mu$ 不能独立指定。

## 共存线的斜率

两相共存要求 $\mu_1=\mu_2$。用每粒子的熵 $s$、体积 $v$ 和潜热 $l=T\Delta s$，沿共存线令两相的 $d\mu=-s\,dT+v\,dp$ 相等，得克拉佩龙方程
$$\frac{dp}{dT}=\frac{l}{T\Delta v}.$$
冰熔化吸热而体积减小，故普通冰的熔点随压强升高而降低。气液平衡时若忽略液相比容、蒸气近似理想气体且汽化潜热近似恒定，克劳修斯克拉佩龙公式为 $\ln(p_2/p_1)=-(l/k_B)(1/T_2-1/T_1)$。

## 范德瓦耳斯气体

仍用每粒子体积，$p=k_BT/(v-b)-a/v^2$。临界等温线的拐点同时满足 $(\partial_vp)_T=(\partial_v^2p)_T=0$，解得
$$v_c=3b,\qquad k_BT_c=\frac{8a}{27b},\qquad p_c=\frac{a}{27b^2}.$$
低于临界温度时，正斜率段的等温压缩率为负，均匀态不稳定。共存压强 $p_*$ 由等面积条件 $\int_{v_l}^{v_g}(p-p_*)\,dv=0$ 确定，这与两相化学势相等一致。
