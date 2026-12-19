# 约束、虚功与拉格朗日方程

## 从约束数自由度

若约束能写成 $f_\alpha(\mathbf r_1,\ldots,\mathbf r_N,t)=0$，称为完整约束。对 $N$ 个空间质点，若有 $s$ 个独立的完整约束，局部可取 $3N-s$ 个广义坐标 $q_j$。平面单摆满足 $x^2+y^2=l^2$，只需一个摆角。能自由改变朝向的车轮在平面上纯滚动，速度限制一般不能积成位置关系。

虚位移在同一时刻比较两个相邻的允许位形，故 $\delta\mathbf r_i=\sum_j(\partial\mathbf r_i/\partial q_j)\delta q_j$。实际位移还含显式时间变化项。光滑支承面若在移动，支持力的虚功为零，实际功却可能不为零。

## 达朗贝尔原理

理想约束力的总虚功为零。把牛顿方程移项，令 $\mathbf F_i$ 只含主动力，得
$$\sum_i(\mathbf F_i-m_i\mathbf a_i)\cdot\delta\mathbf r_i=0.$$
广义力 $Q_j=\sum_i\mathbf F_i\cdot\partial\mathbf r_i/\partial q_j$。利用 $\partial\mathbf v_i/\partial\dot q_j=\partial\mathbf r_i/\partial q_j$，惯性项的系数可写为 $d(\partial T/\partial\dot q_j)/dt-\partial T/\partial q_j$。各 $\delta q_j$ 独立，取 $L=T-V$ 得欧拉拉格朗日方程
$$\frac{d}{dt}\frac{\partial L}{\partial\dot q_j}-\frac{\partial L}{\partial q_j}=Q_j^{\rm nc}.$$
单摆从向下竖直线量角，$L=ml^2\dot\theta^2/2-mgl(1-\cos\theta)$，故 $\ddot\theta+(g/l)\sin\theta=0$。只有小角度下周期才近似为 $2\pi\sqrt{l/g}$。

## 循环坐标与诺特定理

以下取 $Q_j^{\rm nc}=0$。若 $L$ 不含 $q_j$，该坐标称为循环坐标，共轭动量 $p_j=\partial L/\partial\dot q_j$ 守恒。中心力问题中极角是循环坐标，守恒量为 $\mu r^2\dot\theta$，半径变化时角速度也随之变。

诺特定理把作用量的连续对称性与守恒量联系起来。固定时间作无穷小变换 $\delta q_j=\epsilon\eta_j$，若 $\delta L=\epsilon\,dB/dt$，沿运动轨道有
$$\frac{d}{dt}\left(\sum_jp_j\eta_j-B\right)=0.$$
空间平移与转动分别对应动量与角动量。时间平移对称时，$\sum_jp_j\dot q_j-L$ 守恒。
