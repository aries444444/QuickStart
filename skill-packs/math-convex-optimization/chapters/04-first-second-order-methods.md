# 一阶法、牛顿法与内点法

## 下降量与收敛率

设 $f:\mathbb R^n\to\mathbb R$ 凸且在 $x^*$ 取到最小值 $f^*$。若 $\|\nabla f(x)-\nabla f(y)\|\le L\|x-y\|$，$L>0$，称 $f$ 为 $L$ 光滑。沿线段积分并估计梯度差得
$$f(x+d)\le f(x)+\nabla f(x)^Td+\tfrac L2\|d\|^2.$$
取 $x^+=x-\alpha\nabla f(x)$，下降量至少为 $\alpha(1-L\alpha/2)\|\nabla f(x)\|^2$。故 $0<\alpha<2/L$ 时非驻点严格下降。对 $f(x)=Lx^2/2$，步长 $2/L$ 使非零迭代点在正负之间交替。

取 $\alpha=1/L$，由凸性 $f(x)-f^*\le\nabla f(x)^T(x-x^*)$，展开距离平方得
$$f(x^+)-f^*\le\tfrac L2(\|x-x^*\|^2-\|x^+-x^*\|^2).$$
相加消项再用函数值单调性，得 $f(x_k)-f^*\le L\|x_0-x^*\|^2/(2k)$。若对所有 $x,y$，切平面下界还能加上 $\mu\|y-x\|^2/2$，$\mu>0$，称为 $\mu$ 强凸。对该下界关于 $y$ 取最小值得 $\|\nabla f(x)\|^2\ge2\mu(f(x)-f^*)$，代入下降量得函数值误差每步至多乘 $1-\mu/L$，即线性收敛。

## 次梯度与近端梯度

对非光滑凸函数取 $g_k\in\partial f(x_k)$，令 $x_{k+1}=x_k-\alpha_k g_k$，$\alpha_k>0$。若 $\|g_k\|\le G$，展开到最优点的距离平方并用次梯度不等式得
$$\min_{0\le j<k}(f(x_j)-f^*)\le\frac{\|x_0-x^*\|^2+G^2\sum_{j<k}\alpha_j^2}{2\sum_{j<k}\alpha_j}.$$
给定步数 $k$，若初距至多 $R$ 且 $R,G>0$，取常步长 $R/(G\sqrt k)$ 得 $RG/\sqrt k$。这是历次最小值的界。对 $|x|$ 从 0 取次梯度 1 反而会使函数值上升。

最小化 $f+h$ 时，设 $f$ 为 $L$ 光滑凸函数，$h$ 为闭真凸函数，即上图集闭且凸，允许取 $+\infty$，但至少一处有限且不取 $-\infty$。保留 $h$，只对 $f$ 用二次上界，取 $0<\alpha\le1/L$ 得近端梯度步
$$v=x-\alpha\nabla f(x),\qquad x^+=\arg\min_z\{h(z)+\|z-v\|^2/(2\alpha)\}.$$
若 $h(z)=\lambda\|z\|_1$，$\lambda>0$，逐坐标解 $0\in z_i-v_i+\alpha\lambda\partial|z_i|$ 得 $x_i^+=\operatorname{sgn}(v_i)\max(|v_i|-\alpha\lambda,0)$。取 $f(x)=\|Ax-b\|^2/2$，梯度为 $A^T(Ax-b)$，即得迭代软阈值法 ISTA。

## 牛顿步与对数障碍

牛顿法解 $\nabla^2 f(x)d=-\nabla f(x)$ 并取 $x^+=x+d$。若在驻点 $x^*$ 的邻域内 $\nabla^2 f\succeq mI$，$m>0$，且海森矩阵以常数 $M$ 满足利普希茨条件，将梯度差写成沿线段的海森矩阵积分，得
$$\|x^+-x^*\|\le\frac M{2m}\|x-x^*\|^2.$$
初值充分近时才由此保证二次收敛。对 $x^4$，最优点处二阶导数为零，非零点的牛顿步给出 $x^+=2x/3$，只有线性收敛。

对有 $r$ 个凸不等式约束 $f_i(x)\le0$ 的光滑凸问题，在 $Ax=b,f_i(x)<0$ 内用牛顿法最小化 $tf_0(x)-\sum_i\log(-f_i(x))$，$t>0$。精确极小点的等式乘子除以 $t$，再取 $\lambda_i=-1/(tf_i(x))$，即满足原问题的驻点条件。由凸性该点也最小化拉格朗日函数，故对偶间隙为 $-\sum_i\lambda_i f_i(x)=r/t$。逐步增大 $t$，每次回溯时须保持严格可行。
