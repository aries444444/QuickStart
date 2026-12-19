# 电磁感应、麦克斯韦方程与波

## 变化的磁通与电通量

回路正向与曲面法向按右手规则配对。导线元以 $\mathbf u$ 运动，法拉第定律为
$$\mathcal E=\oint_{C(t)}(\mathbf E+\mathbf u\times\mathbf B)\cdot d\mathbf l=-\frac{d}{dt}\int_{S(t)}\mathbf B\cdot d\mathbf S.$$
负号体现楞次定律。若穿过线圈的向上磁通正在减小，感应电流产生向上的磁场，阻碍磁通减小。固定回路中只保留电场的环量。

充电电容器的引线周围取一回路。沿引线截面计算有传导电流 $I$，把积分面改为从极板间穿过，理想真空间隙内传导电流为零，但 $\varepsilon_0\,d\Phi_E/dt=dQ/dt=I$。位移电流使两种选面给出相同的磁场环量。

## 真空与介质中的方程组

真空中以总电荷和总电流为源，
$$\begin{aligned} \nabla\cdot\mathbf E&=\rho/\varepsilon_0,&\nabla\cdot\mathbf B&=0,\\ \nabla\times\mathbf E&=-\partial_t\mathbf B,&\nabla\times\mathbf B&=\mu_0\mathbf J+\mu_0\varepsilon_0\partial_t\mathbf E. \end{aligned}$$
介质中以自由源和宏观场表示，
$$\begin{aligned} \nabla\cdot\mathbf D&=\rho_f,&\nabla\cdot\mathbf B&=0,\\ \nabla\times\mathbf E&=-\partial_t\mathbf B,&\nabla\times\mathbf H&=\mathbf J_f+\partial_t\mathbf D. \end{aligned}$$
对最后一式取散度，得到 $\partial_t\rho_f+\nabla\cdot\mathbf J_f=0$。求解还需给出介质的本构关系及初始、边界条件。

## 坡印廷定理

用 $\mathbf E$ 点乘安培麦克斯韦方程，用 $\mathbf H$ 点乘法拉第方程，再相减。对静止、线性、各向同性且无色散的恒定介质，
$$\partial_t u+\nabla\cdot\mathbf S=-\mathbf J_f\cdot\mathbf E,\qquad \mathbf S=\mathbf E\times\mathbf H,\qquad u=\tfrac12(\mathbf E\cdot\mathbf D+\mathbf B\cdot\mathbf H).$$
稳恒通电电阻中场能不变，焦耳热来自穿过电阻表面向内的能流。

## 平面波与偏振

均匀无源、无损介质中对电场旋度再取旋度，得 $\nabla^2\mathbf E=\mu\varepsilon\partial_t^2\mathbf E$。平面波的传播速率为 $v=1/\sqrt{\mu\varepsilon}$，真空中为 $c$。电场和磁场均横向，$\mathbf B=\hat{\mathbf k}\times\mathbf E/v$。正弦波电场峰值为 $E_0$ 时，平均能流密度为 $E_0^2/(2\mu v)$。

在垂直于传播方向的平面内取两个正交分量。同相或反相给出线偏振，等振幅且相位差为 $\pm\pi/2$ 给出圆偏振，其余非退化情形为椭圆偏振。
