# 稳恒磁场、矢势与磁化

## 运动电荷与稳恒电流

洛伦兹力为 $\mathbf F=q(\mathbf E+\mathbf v\times\mathbf B)$。磁力始终垂直速度。非相对论粒子在匀强磁场中沿场的分速度不变，垂直分量使轨道弯曲，半径 $r=mv_\perp/(|q|B)$，回旋角频率 $\omega_c=|q|B/m$。电荷变号时旋向相反。

真空中细导线元到场点的位移为 $\mathbf R$，毕奥萨伐尔定律和安培环路定理分别给出
$$d\mathbf B=\frac{\mu_0 I}{4\pi}\frac{d\mathbf l'\times\mathbf R}{R^3},\qquad \oint_C\mathbf B\cdot d\mathbf l=\mu_0 I_{\rm enc}.$$
回路正向与穿面电流正向按右手规则确定。无限长直导线外 $B=\mu_0 I/(2\pi r)$。若半径 $a$ 内电流密度均匀，内部回路只包围 $Ir^2/a^2$，故 $B=\mu_0 Ir/(2\pi a^2)$。

## 矢势与库仑规范

由 $\nabla\cdot\mathbf B=0$ 引入 $\mathbf B=\nabla\times\mathbf A$。加上任意光滑标量的梯度不改变磁场。取库仑规范 $\nabla\cdot\mathbf A=0$，将 $\nabla\times\mathbf B=\mu_0\mathbf J$ 化成三个泊松方程。对局域稳恒电流，取无穷远处矢势为零，
$$\nabla^2\mathbf A=-\mu_0\mathbf J,\qquad \mathbf A(\mathbf r)=\frac{\mu_0}{4\pi}\int\frac{\mathbf J(\mathbf r')}{|\mathbf r-\mathbf r'|}\,d^3r'.$$
由斯托克斯定理，$\oint_C\mathbf A\cdot d\mathbf l$ 等于穿过回路的磁通量。换规范后，单值函数梯度的闭合积分为零。

## 从电流环到磁介质

小平面电流环的磁偶极矩 $\mathbf m=I\mathbf S$，面积矢量按右手规则取向。均匀外场中的力矩为 $\mathbf m\times\mathbf B$，固定磁矩的势能为 $-\mathbf m\cdot\mathbf B$，同向时能量最低。

单位体积的磁矩为磁化强度 $\mathbf M$。束缚体电流与面电流分别是 $\mathbf J_b=\nabla\times\mathbf M$ 和 $\mathbf K_b=\mathbf M\times\hat{\mathbf n}_{\rm out}$。均匀轴向磁化的长圆柱只有沿侧面绕行的束缚电流，等效于螺线管。

定义 $\mathbf H=\mathbf B/\mu_0-\mathbf M$，稳恒时 $\nabla\times\mathbf H=\mathbf J_f$。法向从 1 到 2，界面满足
$$\hat{\mathbf n}\cdot(\mathbf B_2-\mathbf B_1)=0,\qquad \hat{\mathbf n}\times(\mathbf H_2-\mathbf H_1)=\mathbf K_f.$$
用 $\mathbf H$ 算环量只计自由电流，求运动电荷受力仍用 $\mathbf B$。
