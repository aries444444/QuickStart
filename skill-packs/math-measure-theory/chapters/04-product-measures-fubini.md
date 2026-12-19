# 乘积测度与积分换序

## 从矩形到截面

设 $(X,\mathcal A,\mu)$ 与 $(Y,\mathcal B,\nu)$ 都是 $\sigma$ 有限测度空间。乘积 $\sigma$ 代数 $\mathcal A\otimes\mathcal B$ 由可测矩形 $A\times B$ 生成。乘积测度由
$$(\mu\times\nu)(A\times B)=\mu(A)\nu(B)$$
唯一确定，零乘无穷按零计。对 $E\in\mathcal A\otimes\mathcal B$ 记 $E_x=\{y:(x,y)\in E\}$。固定 $x$ 时取截面与补、可数并可交换，矩形截面是 $B$ 或空集，故所有 $E_x$ 都可测。

先设两空间测度有限。使 $x\mapsto\nu(E_x)$ 可测且两种次序的截面测度积分相等的集合类含矩形，对补与可数不交并封闭，后者用单调收敛。由 $\pi$–$\lambda$ 定理推广到乘积 $\sigma$ 代数，积分所得集合函数即为乘积测度。一般情形取递增的有限测度矩形穷竭，再用单调收敛。完备化后只能保证几乎所有截面对完备化的因子测度可测。例如取不可测集 $V\subset[0,1]$，则 $\{0\}\times V$ 是平面零测集，零点处的截面却不可测。

## 托内利定理与富比尼定理

对非负乘积可测函数 $f$，托内利定理给出
$$\int f\,d(\mu\times\nu)=\int_X\left(\int_Y f(x,y)\,d\nu(y)\right)d\mu(x)=\int_Y\left(\int_X f(x,y)\,d\mu(x)\right)d\nu(y).$$
等式允许取无穷。由集合结论先得示性函数情形，再取非负线性组合并用简单函数递增逼近。例如对非负可测 $u$，写 $u(x)=\int_0^\infty\mathbf1_{\{t<u(x)\}}\,dt$，得 $\int_X u\,d\mu=\int_0^\infty\mu(u>t)\,dt$。

若 $\int|f|\,d(\mu\times\nu)<\infty$，对 $|f|$ 用上式得两个方向的截面几乎处处可积。再分别处理正负部分并相减，两种累次积分均有限且相等，这就是富比尼定理。实际计算可先按方便的次序对 $|f|$ 积分来验证条件。

## 两次积分都有限仍可能不同

在 $(0,1)^2$ 上取 $f(x,y)=(x^2-y^2)/(x^2+y^2)^2$。直接求导得
$$f=\frac{\partial}{\partial y}\frac{y}{x^2+y^2}=-\frac{\partial}{\partial x}\frac{x}{x^2+y^2}.$$
固定 $x>0$ 先积 $y$ 得 $1/(1+x^2)$，再积 $x$ 得 $\pi/4$。固定 $y>0$ 先积 $x$ 得 $-1/(1+y^2)$，再积 $y$ 得 $-\pi/4$。

在第一象限单位圆内改用极坐标，$|f|\,dx\,dy=|\cos(2\theta)|\,dr\,d\theta/r$。角向积分为正，径向积分发散。交换 $x,y$ 又使函数变号，故正负部分的积分都无穷，两个累次积分都不能代表乘积空间上的积分。
