import type { CourseDiscipline } from '../types'
import { expandBilingualQuery, tokenizeForRag } from './courseRag'
import { getDesktopBridge } from './export'
import { getDisciplineMeta } from './glossary'

type Specialty = Exclude<CourseDiscipline, 'general'>

export interface DisciplineRefDoc {
  id: string
  discipline: Specialty
  title: string
  keywords: string[]
  content: string
}

export interface DisciplinePack {
  discipline: Specialty
  label: string
  tutorGuidance: string
  docs: DisciplineRefDoc[]
}

export const DISCIPLINE_PACKS: Record<Specialty, DisciplinePack> = {
  math: {
    discipline: 'math',
    label: getDisciplineMeta('math').label,
    tutorGuidance: '沿用题目记号，先列定义域和定理条件。区分必要与充分，证明写出关键推理，否定命题给出反例。',
    docs: [
      {
        id: 'math-spectrum',
        discipline: 'math',
        title: '线性代数中的特征值、对角化、谱定理与 SVD',
        keywords: [
          '线代', '矩阵', '特征值', '特征向量', '特征多项式', '代数重数', '几何重数', '对角化',
          '谱定理', '对称矩阵', '正定', '顺序主子式', '奇异值分解', 'SVD', 'linear algebra',
          'eigenvalue', 'eigenvector', 'multiplicity', 'diagonalization', 'diagonalizable', 'spectral theorem',
          'symmetric matrix', 'positive definite', 'positive definiteness', 'singular value decomposition',
        ],
        content: String.raw`在给定数域上，$Av=\lambda v$ 要求 $v\ne0$。特征值（eigenvalue）的代数重数是它作为特征多项式根的重数，几何重数是 $\dim\ker(A-\lambda I)$，后者不超过前者。方阵可对角化当且仅当特征多项式在该域完全分裂且每个根的两种重数相等。把二阶单位阵右上角改成 1，重根 1 的几何重数就降为 1。
实谱定理给出实对称阵 $A=Q\Lambda Q^T$，$Q$ 正交。不同特征值的特征向量正交，重根空间内仍需选正交规范基。实对称阵正定等价于特征值全正，也等价于各阶顺序主子式全正。任意实矩阵有奇异值分解（SVD）$A=U\Sigma V^T$，奇异值取自 $A^TA$ 特征值的非负平方根，勿与 $A$ 的特征值混同。`,
      },
      {
        id: 'math-projection',
        discipline: 'math',
        title: '线性空间、秩与零度、正交投影和最小二乘',
        keywords: [
          '向量空间', '线性空间', '线性映射', '核', '像', '秩', '矩阵的秩', '零空间', '列空间', '秩零度',
          '正交投影', '内积', '最小二乘', '施密特', 'Gram-Schmidt', 'rank-nullity', 'rank', 'kernel',
          'orthogonality', 'linear map', 'inner product', 'nullity', 'projection',
          'null space', 'column space', 'vector space', 'orthogonal projection', 'least squares', 'QR',
        ],
        content: String.raw`向量空间的基是线性无关的生成集。对线性映射 $T:V\to W$，核（kernel）由映到零的向量组成，像（image）由所有输出组成。若 $V$ 有限维，把核的一组基扩充为 $V$ 的基，新增向量的像构成像空间的基，故秩与零度满足 $\dim V=\dim\ker T+\dim\operatorname{im}T$。
在实内积空间中，Gram–Schmidt 依次减去向量在各已有单位正交基向量上的投影，再归一化。余量为零表示线性相关，应跳过。设 $Q$ 的列为 $A$ 列空间的标准正交基，则 $P=QQ^T$ 对称且幂等。最小二乘（least squares）使残差垂直于列空间，即 $A^T(Ax-b)=0$。拟合值 $Pb$ 总是唯一，系数仅在 $A$ 列满秩时唯一。`,
      },
      {
        id: 'math-analysis',
        discipline: 'math',
        title: '实分析中的极限、紧致性、一致连续与一致收敛',
        keywords: [
          '数分', '实分析', '极限', 'ε-δ', '紧致', '紧集', '闭有界', '一致连续', '逐点收敛', '逐点',
          '一致收敛', '上确界', 'Heine-Borel', 'epsilon delta', 'compactness', 'limit',
          '连续', 'real analysis', 'uniform continuity', 'pointwise convergence', 'uniform convergence',
        ],
        content: String.raw`设 $a$ 是定义域的聚点。极限 $\lim_{x\to a}f(x)=L$ 指任给 $\varepsilon>0$，存在 $\delta>0$，使域内满足 $0<|x-a|<\delta$ 的点均有 $|f(x)-L|<\varepsilon$。函数在该点的值不影响极限。
紧致（compact）指任意开覆盖有有限子覆盖。Heine–Borel 定理在欧氏空间把紧致等同于闭且有界。紧集上的连续实函数取得最大最小值且一致连续，即同一 $\delta$ 适用于全域任意两点。逐点收敛允许起始指标依赖于点，一致收敛（uniform convergence）要求 $\sup_x|f_n(x)-f(x)|\to0$。例如 $x^n$ 在 $[0,1]$ 上逐点趋于仅在 1 取 1、其余为零的函数。极限不连续，而连续函数的一致极限连续，故收敛不一致。`,
      },
      {
        id: 'math-calculus',
        discipline: 'math',
        title: '多元微积分、向量场积分与常微分方程',
        keywords: [
          '微积分', '梯度', '散度', '旋度', '通量', '曲面积分', '斯托克斯', '高斯定理',
          '常微分方程', '齐次', '特解', '通解', 'gradient', 'divergence', 'curl', 'Stokes',
          'Gauss', 'flux', 'ODE', 'differential equation', 'calculus',
        ],
        content: String.raw`标量场的梯度 $\nabla f$ 与单位向量点乘给出该方向的方向导数。三维向量场 $F$ 的散度度量局部净流出，旋度度量局部环流密度。设场在所涉区域邻域一阶连续可微，边界分片光滑。对定向光滑曲面，Stokes 定理给出 $\oint_{\partial S}F\cdot dr=\int_S(\nabla\times F)\cdot n\,dS$，边界按右手规则取向。Gauss 定理给出有界体 $\int_V\nabla\cdot F\,dV=\int_{\partial V}F\cdot n\,dS$，法向朝外。内部有奇点时需先挖去并计入内边界。
线性常微分方程（ODE）在系数与右端连续、最高阶系数不为零的区间上，通解为一个特解加齐次通解。$n$ 阶齐次解空间维数为 $n$，非线性方程一般不能叠加。`,
      },
      {
        id: 'math-statistics',
        discipline: 'math',
        title: '概率论与数理统计中的条件期望、极限定理与统计推断',
        keywords: [
          '概率', '统计', '条件期望', '大数定律', '中心极限定理', '最大似然', '极大似然', '概率论',
          '假设检验', '显著性', '第一类错误', '第二类错误', '功效', 'p值', 'p-value', 'CLT',
          'LLN', 'MLE', 'conditional expectation', 'law of large numbers', 'central limit theorem',
          'maximum likelihood', 'hypothesis testing', 'type I error', 'type II error',
        ],
        content: String.raw`对可积变量 $X$，条件期望 $E[X\mid\mathcal G]$ 是关于子 σ 代数 $\mathcal G$ 可测的可积变量，在其中每个事件上的积分都与 $X$ 相同，几乎处处唯一。独立同分布且绝对一阶矩有限时，强大数定律保证样本均值几乎必然趋于均值 $\mu$。若方差 $\sigma^2$ 有限且正，中心极限定理给出 $\sqrt n(\bar X-\mu)/\sigma$ 依分布趋于标准正态。
最大似然估计（MLE）固定观测，选使似然最大的参数，须检查边界。第一类错误是误拒真原假设，第二类是未拒假原假设，功效为 $1-\beta$。在给定原假设模型下，p 值（p-value）是按预定检验统计量得到至少同样极端结果的概率，不能解释为原假设为真的概率。未拒绝也不能证明等效。`,
      },
      {
        id: 'math-algebra',
        discipline: 'math',
        title: '抽象代数中的群、商群、环、域与同态基本定理',
        keywords: [
          '抽象代数', '群论', '群', '正规子群', '商群', '陪集', '同态', '同构', '环', '理想', '域',
          'group', 'normal subgroup', 'quotient group', 'coset', 'homomorphism',
          'isomorphism theorem', 'ring', 'ideal', 'field',
        ],
        content: String.raw`群（group）的二元运算封闭、满足结合律，有单位元且每个元素有逆元，交换律另需假设。子群 $N$ 正规当且仅当对每个 $g\in G$ 有 $gNg^{-1}=N$。这恰好保证陪集乘法 $(aN)(bN)=abN$ 与代表元无关，得到商群。非正规子群也有左陪集，但上述乘法可能无定义。
群同态 $\phi:G\to H$ 的核正规。同态基本定理把 $G/\ker\phi$ 通过 $g\ker\phi\mapsto\phi(g)$ 同构到像，满射时才覆盖整个目标群。环（ring）的加法构成交换群，乘法结合且对加法分配。环同态的核是双边理想，按核取商同样得到像。域（field）是单位元非零且所有非零元可逆的交换环。例如整数模 $n$ 的环在 $n>1$ 时恰于 $n$ 为素数时成域。`,
      },
    ],
  },
  physics: {
    discipline: 'physics',
    label: getDisciplineMeta('physics').label,
    tutorGuidance: '先定系统、参考系、正方向和边界条件，再选定律。说明近似的尺度，用单位、守恒量和极限情形核对结果。',
    docs: [
      {
        id: 'physics-mechanics',
        discipline: 'physics',
        title: '分析力学中的牛顿、拉格朗日与哈密顿表述',
        keywords: [
          '牛顿', '惯性系', '分析力学', '拉格朗日', '广义坐标', '哈密顿', '正则方程', '诺特',
          '对称性', '守恒', '作用量', 'Newton', 'Lagrangian', 'Euler-Lagrange', 'Hamilton', 'Hamiltonian',
          'canonical equations', 'Noether', 'symmetry', 'conservation',
        ],
        content: String.raw`惯性系中，固定质量质点系的总动量变化率等于合外力。若约束理想且完整、主动力有势，取独立广义坐标 $q_i$，令 $L=T-V$。固定端点的作用量驻值条件给出拉格朗日方程 $\dot p_i=\partial L/\partial q_i$，其中 $p_i=\partial L/\partial\dot q_i$ 是正则动量，未必等于机械动量。
若速度到动量的变换局部可逆，令 $H=\sum_i p_i\dot q_i-L$ 并消去速度，哈密顿正则方程为 $\dot q_i=\partial H/\partial p_i$、$\dot p_i=-\partial H/\partial q_i$。诺特定理（Noether）把作用量的连续对称性与守恒量相联系。空间平移、旋转、时间平移分别对应动量、角动量和能量守恒。检验对称性时须把外场和约束计入。`,
      },
      {
        id: 'physics-maxwell',
        discipline: 'physics',
        title: '电磁学中的麦克斯韦方程组与电磁波边界条件',
        keywords: [
          '电磁学', '电场', '磁场', '麦克斯韦', '高斯定律', '安培', '法拉第', '位移电流', '电磁波',
          '边界条件', '麦克斯韦方程', 'Maxwell', 'Maxwell equations', 'Gauss', 'Ampere', 'Ampère', 'Faraday', 'displacement current',
          'electromagnetic waves', 'boundary conditions',
        ],
        content: String.raw`宏观 SI 制中，$\rho,J$ 表示自由电荷与自由电流密度。Maxwell 方程的散度式 $\nabla\cdot D=\rho,\ \nabla\cdot B=0$ 对应高斯定律，任意闭面向外的电位移通量等于所包自由电荷，磁通量为零。
旋度式为 $\nabla\times E=-\partial_t B,\ \nabla\times H=J+\partial_t D$。对固定有向曲面及其右手定向边界，法拉第定律给出 $\oint E\cdot dl=-d\Phi_B/dt$，安培定律给出 $\oint H\cdot dl=I+d\Phi_D/dt$。充电电容间隙不可漏掉位移电流。
对静止界面上的有界分片光滑波场，若无自由面电荷和面电流，$D,B$ 法向分量和 $E,H$ 切向分量连续。介电常数改变时，电场法向分量可跳变。`,
      },
      {
        id: 'physics-quantum',
        discipline: 'physics',
        title: '量子力学中的态、对易关系、不确定性与微扰论',
        keywords: [
          '量子力学', '薛定谔', '波函数', '算符', '对易', '不确定性', '测不准', '本征态', '微扰论',
          '简并', 'Schrodinger', 'Schrödinger', 'commutator', 'uncertainty principle',
          'eigenstate', 'perturbation theory', 'degeneracy',
        ],
        content: String.raw`归一化纯态服从薛定谔方程 $i\hbar\partial_t|\psi\rangle=H|\psi\rangle$。对不显含时间的哈密顿量，能量本征态只积累整体相位。测得某一离散本征值的概率为态在对应本征子空间上投影的模方，简并时需合计整个子空间。
对满足算符乘积定义域条件且方差有限的态，自伴算符满足 $\Delta A\Delta B\ge|\langle[A,B]\rangle|/2$，对易子（commutator）为 $AB-BA$。由 $[x,p_x]=i\hbar I$ 得位置与动量标准差之积至少为 $\hbar/2$，这描述态的统计离散程度。定态微扰 $H=H_0+\lambda V$ 对孤立非简并能级的一阶能量修正为 $\lambda\langle n|V|n\rangle$。遇简并先在简并子空间内对角化微扰。`,
      },
      {
        id: 'physics-thermo',
        discipline: 'physics',
        title: '热力学四定律、热力学势与统计物理',
        keywords: [
          '热力学', '统计物理', '熵', '内能', '焓', '自由能', '麦克斯韦关系', '配分函数', '正则系综',
          'thermodynamics', 'entropy', 'enthalpy', 'Helmholtz', 'Gibbs', 'free energy',
          'Maxwell relations', 'partition function', 'canonical ensemble',
        ],
        content: String.raw`第零定律指出热平衡具有传递性。第一定律取系统对外做功为正，$dU=\delta Q-\delta W$。第二定律要求孤立系统熵不减，等号对应可逆过程。第三定律的完美晶体表述要求基态唯一，温度趋于绝对零度时熵趋于零。
固定组成、仅有体积功的简单可压缩系统在相邻平衡态间满足 $dU=T\,dS-p\,dV$。焓 $H=U+pV$、自由能 $F=U-TS$ 与 $G=H-TS$ 的自然变量分别为 $(S,p),(T,V),(T,p)$。由 $F$ 的连续混合二阶偏导相等得麦克斯韦关系 $(\partial S/\partial V)_T=(\partial p/\partial T)_V$。正则系综按微观态求配分函数（partition function）$Z=\sum_i e^{-E_i/(k_BT)}$，则 $F=-k_BT\ln Z$。`,
      },
      {
        id: 'physics-scaling',
        discipline: 'physics',
        title: '工程物理中的量纲分析、极限检验与近似展开',
        keywords: [
          '量纲分析', '无量纲', '极限情形', '泰勒展开', '小参数', '微扰', '近似', '单摆', '误差',
          'dimensional analysis', 'Buckingham', 'limiting case', 'Taylor expansion',
          'small parameter', 'approximation', 'perturbation',
        ],
        content: String.raw`列出控制问题的变量，把各量在基本量纲上的指数写成矩阵。若有 $n$ 个变量，量纲矩阵秩为 $r$，则 Buckingham Π 定理可用 $n-r$ 个独立无量纲组合描述量纲齐次的关系。相加各项须同量纲，指数和对数的自变量须无量纲。量纲无法确定纯数系数或函数形状。
例如理想单摆的周期可写成 $\sqrt{\ell/g}\,f(\theta_0)$。以弧度计的小振幅为微扰参数，泰勒展开（Taylor expansion）给出 $\sin\theta=\theta-\theta^3/6+O(\theta^5)$。保留线性项得周期 $2\pi\sqrt{\ell/g}$，力的相对误差为二阶。可检查摆长增大与重力减弱时周期的变化方向。若展开项含随时间增长的因子，即使参数很小，长时间近似也可能失效。`,
      },
    ],
  },
  cs: {
    discipline: 'cs',
    label: getDisciplineMeta('cs').label,
    tutorGuidance: '先定义输入规模、计算模型和不变量。给出正确性理由、时间与空间代价，注明最坏、期望或摊还口径，并测边界例。',
    docs: [
      {
        id: 'cs-complexity',
        discipline: 'cs',
        title: '算法分析中的渐近记号、主定理、摊还代价与 NP 完全性',
        keywords: [
          '复杂度', '渐近', '主定理', '递推式', '摊还', '均摊', '归约', '规约', 'NP完全', 'NP困难',
          'complexity', 'big O', 'asymptotic', 'master theorem', 'amortized analysis',
          'NP-complete', 'NP-hard', 'NP completeness', 'reduction', 'Θ', 'Ω',
        ],
        content: String.raw`对最终非负的函数，$O$ 给出渐近常数倍上界，$\Omega$ 给下界，$\Theta$ 要求两者兼有。对 $T(n)=aT(n/b)+f(n)$，设 $a\ge1,b>1$ 为常数，基本情形代价为常数，$f$ 最终为正，令 $p=\log_b a$。主定理（master theorem）以 $n^p$ 为基准。若 $f$ 小至少一个多项式因子，则 $T=\Theta(n^p)$。若同阶则再乘 $\log n$。若大至少一个多项式因子且最终有 $af(n/b)\le cf(n)$，常数 $0<c<1$，则 $T=\Theta(f)$。
摊还分析约束操作序列的总代价，无需概率假设，如空表倍增追加摊还常数。证明判定问题 B 为 NP 完全，须证 B 属于 NP，再把已知 NP 完全问题多项式时间多对一归约到 B，方向不可倒置。`,
      },
      {
        id: 'cs-algorithms',
        discipline: 'cs',
        title: '分治、动态规划、贪心、最短路与网络流',
        keywords: [
          '分治', '动态规划', '无后效性', '状态转移', '背包', '贪心', '交换论证', '图论', '最短路',
          '最大流', '最小割', '残量网络', '最短路径', 'divide and conquer', 'dynamic programming', 'DP',
          'greedy', 'shortest path', 'Dijkstra', 'Bellman-Ford', 'max flow', 'min cut',
        ],
        content: String.raw`分治拆分实例，递归求解后合并。动态规划（DP）复用重叠子问题，状态应保留决定后续可行选择与增量收益的全部信息，满足无后效性。写明状态、边界、转移和依赖顺序。例如正整数重量的 0/1 背包，以容量上限为状态，空集价值为零。压成一维后每件物品须倒序更新容量，正序会允许重复选取。
贪心需证明局部选择安全。交换论证把某个最优解的首步换成贪心选择且不损失目标值，再归纳。非负边权下 Dijkstra 每次确定暂定距离最小的未定点。有负边可用 Bellman–Ford，若可达负环能通向目标，则无有限最短路。单源单汇容量网络中，残量反向边允许撤回旧流。无增广路时源点可达集给出最小割，割容量等于最大流值（max-flow min-cut）。`,
      },
      {
        id: 'cs-os',
        discipline: 'cs',
        title: '操作系统中的虚拟内存、线程同步与死锁',
        keywords: [
          '操作系统', '并发', '进程', '线程', '页表', '缺页', '虚拟内存', '互斥锁', '信号量',
          '条件变量', '死锁', 'operating system', 'process', 'thread', 'virtual memory',
          'page table', 'TLB', 'deadlock', 'mutex', 'semaphore', 'condition variable',
        ],
        content: String.raw`进程（process）拥有地址空间等资源。同一进程的线程共享地址空间，各自保存寄存器上下文和栈。页表把虚页号映到物理页框并记录访问权限，页内偏移保持不变。TLB 缓存地址翻译，未命中可由查页表解决，未必缺页。合法页面尚未驻留时，内核可按需调入后重试指令。
互斥锁（mutex）保护临界区，计数信号量以许可数控制并发。使用条件变量时，持锁检查共享谓词，在 while 循环中等待。等待原子地释放锁并阻塞，返回前重新持锁，醒来后条件可能已被其他线程改变。经典资源死锁需要互斥、占有且等待、不可抢占和循环等待同时成立。统一按严格递增的资源顺序加锁可破坏循环等待。多实例资源分配图中出现环仍可能有线程完成并释放资源。`,
      },
      {
        id: 'cs-architecture',
        discipline: 'cs',
        title: '计算机组成与网络中的缓存、流水线与 TCP',
        keywords: [
          '计算机组成', '计组', '计网', '缓存', '局部性', '一致性', '伪共享', '流水线', '冒险',
          '三次握手', '滑动窗口', '拥塞控制', '可靠传输', '慢启动', 'cache', 'locality', 'coherence',
          'pipeline', 'hazard', 'TCP', 'congestion control', 'sliding window', 'handshake',
        ],
        content: String.raw`时间局部性指近期访问的数据可能很快复用，空间局部性指邻近地址可能接着被访问。缓存一致性（cache coherence）约束同一地址的写入次序，不能单独保证跨地址的顺序一致性。不同核写同一缓存行中的不同变量也可能反复失效，称为伪共享。流水线的结构、数据、控制冒险分别源于资源冲突、数据依赖和控制流不确定，可用资源复制、旁路或停顿、分支预测缓解。
TCP 三次握手用 SYN、SYN+ACK、ACK 同步双方初始序号。字节序号、累计确认、重传与去重支持可靠有序字节流，不保留消息边界。滑动窗口下，在途数据受接收窗口 rwnd 和拥塞窗口 cwnd 中较小者限制。前者保护接收方，后者调节网络负载。经典慢启动按确认扩窗，拥塞避免阶段增长较缓。`,
      },
      {
        id: 'cs-learning',
        discipline: 'cs',
        title: '机器学习中的偏差、方差、凸优化与泛化界',
        keywords: [
          '机器学习', '偏差', '方差', '正则化', '过拟合', '凸优化', '梯度下降', '交叉熵', '最大似然',
          '泛化界', 'machine learning', 'bias variance', 'regularization', 'overfitting',
          'convex optimization', 'gradient descent', 'cross entropy', 'maximum likelihood', 'generalization',
        ],
        content: String.raw`平方损失下，对固定输入和独立测试样本，期望预测误差分解为偏差平方、估计方差与不可约噪声方差。正则化（regularization）约束模型复杂度，可能用较大偏差换取较低方差。独立样本的分类条件似然取负对数再平均，得到独热标签的平均交叉熵。加惩罚后目标通常已改变。
无约束可微凸函数的驻点是全局极小点。若梯度为 $L$-Lipschitz 且存在最优解，梯度下降用步长 $1/L$（$L>0$）时目标差为 $O(1/k)$。对事先固定的有限假设集 $H$、独立同分布的 $n$ 个样本和零一损失，以至少 $1-\delta$ 的概率，所有假设的真实风险与经验风险之差的绝对值均不超过 $\sqrt{\ln(2|H|/\delta)/(2n)}$，其中 $0<\delta<1$。`,
      },
      {
        id: 'cs-data',
        discipline: 'cs',
        title: '编译原理与数据库中的语法分析、事务和索引',
        keywords: [
          '编译', '词法', '语法分析', '数据库', '事务', '隔离级别', '脏读', '不可重复读', '幻读',
          '快照隔离', '可串行化', 'B+树', '索引', 'compiler', 'lexer', 'parser', 'ACID', 'MVCC',
          'transaction', 'isolation', 'dirty read', 'phantom read', 'B+ tree', 'SQL',
        ],
        content: String.raw`词法分析（lexer）将字符流切成标识符、常量、运算符等记号。语法分析（parser）按文法组织记号，结合性和优先级决定表达式树形。能成功解析的表达式仍可能在类型检查时失败。
数据库事务的 ACID 指原子性、一致性、隔离性、持久性。脏读看到了未提交的写入，不可重复读指重读同一行时值发生变化，幻读指相同谓词查询的匹配行集合发生变化。按标准最低保证，读已提交防脏读，可重复读还防不可重复读，可串行化要求结果等价于某种串行执行。多版本并发控制（MVCC）按可见性规则读版本，快照隔离仍可能发生写偏差，例如两人各见对方值班后同时取消各自排班。B+ 树内部节点存分隔键和子指针，有序叶层通过链指针支持范围扫描。`,
      },
    ],
  },
  economics: {
    discipline: 'economics',
    label: getDisciplineMeta('economics').label,
    tutorGuidance: '写清行为主体、约束、均衡条件和保持不变的量。区分短期与长期、相关与因果，交代识别假设和指标单位。',
    docs: [
      // [Slutsky equation, Wisconsin](https://www.ssc.wisc.edu/~jkennan/teaching/Slutsky.pdf)
      {
        id: 'economics-micro',
        discipline: 'economics',
        title: '微观经济学中的消费者选择、一般均衡与市场失灵',
        keywords: [
          '微观', '效用最大化', '预算约束', '边际替代率', '斯勒茨基', '替代效应', '收入效应',
          '一般均衡', '市场失灵', '外部性', '信息不对称', '逆向选择', 'microeconomics', 'utility',
          'Slutsky', 'MRS', 'general equilibrium', 'externality', 'asymmetric information', 'market failure',
        ],
        content: String.raw`消费者在 $p\cdot x\le m$、$x\ge0$ 下最大化效用。价格为正、效用可微且严格递增时，内点最优要求各商品每元边际效用相等，角点须检查单侧变化。需求单值可微时，斯勒茨基方程（Slutsky）为 $\partial_{p_j}x_i=\partial_{p_j}h_i-x_j\partial_m x_i$。补偿需求 $h$ 固定原效用，首项为替代效应。自身替代效应非正，但强烈的劣等品收入效应可使普通需求随自身价格上升。
竞争性一般均衡要求家庭和厂商分别最优化且各市场出清。在完全市场、价格接受、偏好局部非饱和且无外部性等条件下，竞争均衡配置帕累托有效。污染使私人边际成本低于社会边际成本，信息不对称则可能让低风险投保人退出，形成逆向选择。`,
      },
      {
        id: 'economics-games',
        discipline: 'economics',
        title: '博弈论中的纳什均衡、子博弈精炼与信号传递',
        keywords: [
          '博弈论', '纳什均衡', '最佳回应', '混合策略', '子博弈', '逆向归纳', '贝叶斯博弈',
          '信号传递', '分离均衡', '混同均衡', 'game theory', 'Nash', 'Nash equilibrium', 'mixed strategy',
          'subgame perfect', 'backward induction', 'Bayesian game', 'signaling', 'signalling', 'SPNE',
        ],
        content: String.raw`纳什均衡（Nash equilibrium）要求固定他人策略后，每位参与者都无法通过单方偏离提高期望收益。有限博弈存在混合策略均衡，纯策略均衡可能不存在。求混合均衡时，用对手的混合概率使自己以正概率采用的各行动收益相等，还要检查支持集外没有更优行动。
动态博弈的策略须说明每个信息集上的选择，包括均衡路径外的选择。子博弈精炼均衡要求在每个子博弈中都构成纳什均衡，可排除不可信威胁。有限完全且完美信息博弈可由末端逆向归纳。贝叶斯博弈（Bayesian game）以类型刻画私人信息，各类型按条件信念最大化期望收益。信号博弈中，不同类型可分离或混同。检验完美贝叶斯均衡时要核对发送者的激励、接收者的序贯理性及路径上信念的贝叶斯更新。`,
      },
      {
        id: 'economics-macro',
        discipline: 'economics',
        title: '宏观经济学中的 IS–LM、总供求、通胀与增长',
        keywords: [
          '宏观', 'IS-LM', 'AS-AD', 'AD-AS', '总需求', '总供给', '菲利普斯', '通胀', '失业',
          '索洛', '经济增长', '稳态', '货币政策', '财政政策', 'macroeconomics', 'Phillips curve',
          'Solow', 'inflation', 'monetary policy', 'fiscal policy', 'aggregate demand',
        ],
        content: String.raw`短期价格给定的封闭经济中，IS 表示产品市场均衡，LM 表示实际货币供求相等。在常规斜率下，增加政府购买使 IS 右移，收入与利率上升，部分私人投资被挤出。增加实际货币供给使 LM 下移，利率下降带动投资。流动性陷阱中这一渠道可能很弱。
让价格水平变化可导出总需求 AD，与总供给 AS 联立决定产出和价格。不利供给冲击可同时推高价格、压低产出。预期扩展的菲利普斯曲线（Phillips curve）把通胀联系到预期通胀、失业缺口和供给冲击，短期权衡不能直接外推到长期。连续时间索洛模型中，每单位有效劳动资本满足 $\dot k=sf(k)-(n+g+\delta)k$，依次计入储蓄、人口增长、技术进步与折旧。标准模型中提高储蓄率提升稳态资本水平，不永久提高人均增长率。`,
      },
      {
        id: 'economics-causal',
        discipline: 'economics',
        title: '计量经济学中的线性回归、工具变量与因果推断',
        keywords: [
          '计量', '因果推断', '普通最小二乘', '线性回归', '高斯马尔可夫', '内生性', '工具变量',
          '平行趋势', '双重差分', '面板', '固定效应', 'econometrics', 'OLS', 'Gauss-Markov',
          'endogeneity', 'IV', 'instrumental variable', 'DID', 'difference in differences', 'fixed effects',
          '遗漏变量', 'omitted variable bias',
        ],
        content: String.raw`在线性模型 $y=X\beta+u$ 中，若 $X$ 列满秩、$E[u\mid X]=0$ 且 $\operatorname{Var}(u\mid X)=\sigma^2 I$，高斯–马尔可夫定理保证普通最小二乘（OLS）在线性无偏估计中方差最小，无需正态性。遗漏与解释变量相关的结果决定因素可致内生性，稳健标准误无法修复该偏差。工具变量（IV）须在给定控制变量后与内生变量相关、外生，且满足排除限制。
两组两期双重差分（DID）用处理组前后变化减对照组变化。无预期效应、无组间干扰且未处理潜在结果满足平行趋势时，可识别处理组平均效应。处理前走势相似只能提供支持。面板个体固定效应消去不随时间变化的个体差异，时间固定效应吸收共同冲击，两者都可能遗漏组别特有的时变混杂。`,
      },
      // [Option pricing, Stanford](https://stanford.edu/~ashlearn/RLForFinanceBook/appendix5.pdf)
      // [Duration and convexity, MIT](https://web.mit.edu/15.415f/www/summary1.pdf)
      {
        id: 'economics-finance',
        discipline: 'economics',
        title: '金融学中的无套利、资产定价、期权与债券风险',
        keywords: [
          '金融', '无套利', '资本资产定价', '有效市场', '期权', '债券', '久期', '凸性', '风险中性',
          'arbitrage', 'CAPM', 'beta', 'EMH', 'efficient market', 'Black-Scholes', 'option pricing',
          'bond', 'duration', 'convexity',
        ],
        content: String.raw`无摩擦且可卖空时，无套利要求各状态现金流相同的组合价格相等。标准单期 CAPM 在同质预期、均值方差选择和可按无风险利率借贷等条件下给出 $E[R_i]-r_f=\beta_i(E[R_m]-r_f)$，其中 $\beta_i$ 为资产与市场收益的协方差除以市场方差。有效市场假说（EMH）须指明信息集，检验异常收益也依赖风险调整模型。
在无摩擦连续交易、无股息股价服从几何布朗运动、波动率和无风险利率恒定时，Black–Scholes 模型用动态复制把欧式期权价格化为风险中性预期支付的折现值。固定现金流债券收益率小幅变化时，$\Delta P/P\approx-D\Delta y+C(\Delta y)^2/2$，修正久期 $D=-P'/P$，凸性 $C=P''/P$，导数对收益率取，100 个基点应代入 0.01。`,
      },
    ],
  },
  biomed: {
    discipline: 'biomed',
    label: getDisciplineMeta('biomed').label,
    tutorGuidance: '从分子、细胞到器官说明机制，标明物种和适用条件。涉及研究结果时交代人群、对照和不确定性，勿据此作个人诊断或用药建议。',
    docs: [
      {
        id: 'biomed-molecular',
        discipline: 'biomed',
        title: '中心法则与基因表达中的复制、转录、剪接和翻译',
        keywords: [
          '分子生物学', '中心法则', '基因表达', '复制', '转录', '剪接', '蛋白质翻译', '原核', '真核',
          '核糖体', '启动子', '密码子', 'DNA', 'RNA', 'mRNA', 'central dogma', 'replication',
          'transcription', 'splicing', 'translation', 'gene expression', 'ribosome',
        ],
        content: String.raw`中心法则（central dogma）讨论序列信息的传递。DNA 可复制，经转录形成 RNA，信使 RNA 经翻译形成多肽。逆转录允许信息由 RNA 回到 DNA，不涉及从蛋白质读回核酸序列。DNA 复制是半保留的，聚合酶在引物的 3′ 端延伸，新链沿 5′ 到 3′ 方向合成。两条模板反向平行，因此前导链连续合成，后随链形成冈崎片段再连接。
启动子参与定位转录起点，调控蛋白可改变转录起始频率。细菌没有核膜隔离，转录与翻译可偶联。真核细胞核内典型前体 mRNA 经加帽、剪接和加多聚腺苷酸尾后输出。可变剪接（alternative splicing）使同一基因产生不同转录本。核糖体沿 mRNA 从 5′ 向 3′ 读取密码子，多肽从氨基端向羧基端延长。`,
      },
      {
        id: 'biomed-metabolism',
        discipline: 'biomed',
        title: '生物化学中的酶动力学、糖代谢与氧化磷酸化',
        keywords: [
          '生化', '酶动力学', '米氏方程', '竞争性抑制', '非竞争性抑制', '竞争抑制', '糖酵解', '三羧酸循环', '呼吸链',
          '氧化磷酸化', 'Michaelis-Menten', 'Km', 'Vmax', 'competitive inhibition', 'noncompetitive',
          'glycolysis', 'Krebs', 'TCA', 'citric acid cycle', 'oxidative phosphorylation', 'ATP',
        ],
        content: String.raw`简单单底物酶反应在底物远多于酶、逆反应可忽略且酶底物复合物近似稳态时，初速满足米氏方程（Michaelis–Menten）$v=V_{\max}[S]/(K_m+[S])$。半最大速率时 $[S]=K_m$，它一般不等于解离常数。可逆竞争性抑制使表观 $K_m$ 升高而最大速率不变。纯非竞争性抑制剂对游离酶和酶底物复合物亲和力相同，降低最大速率而不改变 $K_m$。
糖酵解在胞质中把每个葡萄糖转成两个丙酮酸，净得两个 ATP 和两个 NADH。好氧条件下，丙酮酸氧化生成乙酰辅酶 A，进入三羧酸循环，草酰乙酸再生。线粒体内膜呼吸链将电子最终交给氧，建立质子电化学梯度。质子经 ATP 合酶回流驱动磷酸化，解偶联时耗氧与 ATP 产量可分离。`,
      },
      {
        id: 'biomed-signaling',
        discipline: 'biomed',
        title: '膜电位、动作电位、细胞信号转导与稳态',
        keywords: [
          '膜电位', '动作电位', '能斯特', '去极化', '复极化', '受体', '信号转导', '稳态', '负反馈',
          '膜电导', 'GPCR', 'RTK', 'cAMP', 'MAPK', 'Nernst', 'membrane potential', 'action potential',
          'signal transduction', 'homeostasis', 'negative feedback',
        ],
        content: String.raw`取膜内相对膜外电位，单一离子的平衡电位满足能斯特方程（Nernst）$E_i=(RT/z_iF)\ln(a_{\rm out}/a_{\rm in})$，其中 $z_i$ 带符号，$a$ 为活度。静息膜电位取决于多种离子的梯度和相对通透性。典型神经轴突达阈值后，电压门控钠通道开放形成去极化正反馈，随后钠通道失活和钾外流促复极。钠钾泵长期维持梯度，刺激增强主要改变放电频率。
G 蛋白偶联受体（GPCR）可经刺激性 G 蛋白激活腺苷酸环化酶，升高 cAMP 并激活蛋白激酶 A。典型受体酪氨酸激酶（RTK）经二聚和交叉磷酸化招募信号蛋白，启动 Ras–MAPK 级联。稳态负反馈使响应抵消偏差，如血糖升高促进胰岛素分泌，进而促进血糖回落。`,
      },
      // [Adaptive immune response, OpenStax](https://openstax.org/books/biology-2e/pages/42-2-adaptive-immune-response)
      {
        id: 'biomed-immunity',
        discipline: 'biomed',
        title: '孟德尔遗传、基因连锁与免疫识别',
        keywords: [
          '遗传学', '孟德尔', '分离定律', '连锁', '重组率', '免疫学', '先天免疫', '适应性免疫',
          '抗原呈递', 'T细胞', 'B细胞', '抗体', 'Mendel', 'linkage', 'recombination', 'innate immunity',
          'adaptive immunity', 'MHC', 'CD4', 'CD8', 'T cell', 'B cell', 'antigen',
        ],
        content: String.raw`二倍体杂合子的等位基因在形成配子时分离。双杂合子互交出现 9∶3∶3∶1 表型比，要求两位点独立分配、各自完全显性、无上位作用且配子随机结合、存活机会相等。连锁（linkage）使亲本型配子较多，交换可产生重组型。重组率接近 50% 时难以区分远距离连锁与位于不同染色体。
先天免疫以模式识别受体快速应答，适应性免疫依赖抗原特异性克隆扩增并形成记忆。多数有核细胞通过 MHC I 向 CD8 T 细胞呈递内源肽，专业抗原呈递细胞通过 MHC II 向 CD4 T 细胞呈递外源肽，交叉呈递是例外。初始 T 细胞活化通常还需共刺激。对蛋白抗原，B 细胞识别天然抗原并呈递其肽段，获得辅助性 T 细胞信号后可发生类别转换并分化为浆细胞或记忆细胞。`,
      },
      // [Pharmacokinetics](https://www.ncbi.nlm.nih.gov/books/NBK557744/)
      // [Test performance](https://www.ncbi.nlm.nih.gov/books/NBK98249/)
      // [Survival analysis](https://pmc.ncbi.nlm.nih.gov/articles/PMC2940174/)
      {
        id: 'biomed-clinical',
        discipline: 'biomed',
        title: '药理学与临床生物统计中的效应、诊断和生存分析',
        keywords: [
          '药理', '药代', '药动学', '药效', '清除率', '半衰期', '治疗窗', '灵敏度', '敏感度', '特异度',
          '特异性', '预测值', '生存分析', '删失', 'PK', 'PD', 'EC50', 'ROC', 'AUC', 'Kaplan-Meier',
          'pharmacokinetics', 'pharmacodynamics', 'half-life', 'sensitivity', 'specificity', 'survival',
        ],
        content: String.raw`一室模型且一级消除时，消除半衰期 $t_{1/2}=(\ln2)V_d/CL$，其中 $V_d$ 为表观分布容积，$CL$ 为清除率。药效学中，$EC_{50}$ 是产生半数最大效应的浓度。在同一效应尺度下，较低的半效浓度提示较高效价，最大效应未必更大。治疗窗描述有效与出现不可接受毒性之间的浓度范围，个体间可有差异。
灵敏度（sensitivity）是患者中检测阳性的比例，特异度（specificity）是非患者中检测阴性的比例。阳性预测值还取决于患病率。ROC 曲线随阈值变化，以 1 减特异度为横轴，以灵敏度为纵轴。右删失表示只知道截至某时尚未发生事件。在独立删失假设下，Kaplan–Meier 估计把各事件时点的条件存活比例连乘，删失只改变后续风险集。`,
      },
    ],
  },
  humanities: {
    discipline: 'humanities',
    label: getDisciplineMeta('humanities').label,
    tutorGuidance: '先界定概念和语境，区分原文、事实、推论与评价。用证据支持主张并检验相反解释，缺少出处、法域或年代时明示限制。',
    docs: [
      {
        id: 'humanities-logic',
        discipline: 'humanities',
        title: '哲学论证中的演绎、归纳与逻辑反例',
        keywords: [
          '哲学', '逻辑', '论证', '演绎', '归纳', '必要条件', '充分条件', '谬误', '反例', '肯定后件',
          '否定前件', 'logic', 'argument', 'deduction', 'induction', 'necessary', 'sufficient',
          'fallacy', 'counterexample', 'validity', 'soundness',
        ],
        content: String.raw`重构论证先标明结论、明示前提和隐含前提。演绎有效（valid）意味着不可能前提全真而结论为假。有效且前提全真才是健全论证（sound argument）。归纳由样本支持范围更广的结论，强弱取决于样本代表性、背景知识和竞争解释，新证据可以削弱原有结论。
若 $P\Rightarrow Q$，则 P 是 Q 的充分条件，Q 是 P 的必要条件。逆否命题与原命题等价，逆命题未必成立。例如整数能被 4 整除就能被 2 整除，取 6 即可同时揭示肯定后件和否定前件的错误。反驳全称断言只需一个满足前件却违反后件的实例。批评论证时还要检查中途是否偷换概念、循环使用待证结论，或把对方主张弱化成容易攻击的稻草人。`,
      },
      {
        id: 'humanities-history',
        discipline: 'humanities',
        title: '史学方法中的史料批判、语境化与互证',
        keywords: [
          '历史', '史学', '史料', '一手史料', '二手文献', '语境化', '互证', '时代错置', '档案',
          'historiography', 'primary source', 'secondary source', 'source criticism',
          'contextualization', 'corroboration', 'anachronism',
        ],
        content: String.raw`一手史料（primary source）和二手文献的区分取决于研究问题。一部后世编写的战争史，对战场经过是二手研究，对成书时代如何纪念战争则可作一手史料。外部批判核查作者、成文时间、载体、版本和传承链，内部批判追问作者能观察到什么、写给谁、为何采用这种体裁，以及哪些内容可能被删去。
语境化（contextualization）要用当时的制度、词义和行动者可获得的信息解释选择。避免用后来形成的民族边界或必然结局倒推当时动机。互证要追查材料是否独立，多家报纸转载同一电讯只能算一条消息链。若账簿与回忆录矛盾，可先核对时间范围、计量口径和记述目的。以档案沉默推断事件未发生前，须说明若事件发生，为何理应留下且保存记录。`,
      },
      {
        id: 'humanities-literature',
        discipline: 'humanities',
        title: '文学理论与文本细读中的结构、叙事和互文',
        keywords: [
          '文学', '细读', '结构主义', '阐释学', '解释学', '叙事学', '叙述者', '聚焦', '修辞', '互文性',
          '隐喻', '反讽', 'close reading', 'structuralism', 'hermeneutics', 'narratology',
          'focalization', 'rhetoric', 'intertextuality', 'narrator', 'narrative theory',
        ],
        content: String.raw`文本细读（close reading）从可定位的措辞、句法、节奏和意象入手，把形式变化与解释联系起来。结构主义考察符号在差异系统中的位置，可追踪内外、城乡等对立在哪些段落被建立或打破。阐释学循环要求用整体理解局部，再让异常细节修正对整体的预期，同时交代读者所处的历史视野。
叙事学区分谁在讲述与谁在感知，后者涉及聚焦（focalization）。比较故事时序与叙述顺序、篇幅和重复频率，说明信息何时被延迟或隐去。第一人称叙述者不能直接等同作者。分析隐喻应指出两个语义领域如何映射，判断反讽应寻找字面与语境的张力。主张互文关系时，可并置引语、典故或体裁惯例，解释改写产生的新意义，仅有主题相似不足以证明直接影响。`,
      },
      {
        id: 'humanities-methods',
        discipline: 'humanities',
        title: '社会科学研究设计中的抽样、测量与效度',
        keywords: [
          '社会科学', '研究方法', '质性', '定性研究', '量化', '定量研究', '访谈', '操作化', '抽样',
          '选择偏差', '信度', '效度', 'qualitative', 'quantitative', 'operationalization', 'sampling bias',
          'reliability', 'construct validity', 'external validity', 'internal validity',
        ],
        content: String.raw`先写明研究问题、分析单位、目标总体与比较对象。质性研究可通过目的抽样选择有信息的个案，结合访谈、观察与材料编码追踪机制，记录研究者立场并主动寻找负例。量化研究把概念操作化（operationalization）为可重复记录的指标，预先说明取值、时间窗、缺失处理和比较方式。两类证据可互相检验，也可能因测量层次不同而分歧。
信度（reliability）考察重复测量或不同编码者的一致程度，构念效度考察指标能否支持预期解释。例如刷卡次数可以稳定记录入馆行为，却未必反映学习投入。仅调查自愿回应者会有选择偏差，扩大同类样本难以消除它。概率抽样有助于向总体推断，随机分配有助于组间因果比较。内部效度关注替代解释能否排除，外部效度关注结论能否推广。`,
      },
      // [IRAC, Monash](https://guides.lib.monash.edu/legal-problem-solving/application)
      // [Burden of production, Cornell LII](https://www.law.cornell.edu/wex/burden_of_production)
      {
        id: 'humanities-law',
        discipline: 'humanities',
        title: '法律解释与案例分析中的 IRAC、要件事实和举证责任',
        keywords: [
          '法学', '法律解释', '案例分析', '文义解释', '体系解释', '目的解释', '要件事实', '举证责任',
          '证明责任', '证明标准', '判例', '抗辩', 'IRAC', 'legal reasoning', 'statutory interpretation',
          'case analysis', 'burden of proof', 'precedent',
        ],
        content: String.raw`IRAC 按争点（Issue）、规则（Rule）、适用（Application）、结论（Conclusion）组织分析。把争点写成具体法律问题，先核对法域、事实发生时间、规范效力和适用版本。文义解释考察通常用法与法定定义，体系解释比较同一制度的关联条款和例外，目的解释结合可核实的立法材料与规范保护目标。解释有分歧时，应说明取舍理由及其文本边界。
适用时把请求依据拆成构成要件，逐项对应已知事实、证据和争议，再处理抗辩与反例。援引判例须核对其约束力和关键事实能否类比。区分提出证据的责任与事实真伪不明时承担不利后果的责任。举证责任的分配、推定及证明标准取决于适用法和程序，不能一概而论。证据不足时，分别说明不同事实认定会怎样改变结论。`,
      },
    ],
  },
}

export function getDisciplinePack(discipline?: CourseDiscipline): DisciplinePack | null {
  return discipline && discipline !== 'general' ? DISCIPLINE_PACKS[discipline] ?? null : null
}

export function getDisciplineDocCount(discipline?: CourseDiscipline): number {
  return getDisciplinePack(discipline)?.docs.length ?? 0
}

// Bound English codes so e.g. "physics" cannot match CS and "final" cannot match FIN.
const coursePatterns: [Specialty, RegExp][] = [
  [
    'math',
    /数学|线代|线性代数|微积分|概率|数分|高数|(?<!生物|医学)统计(?!物理|力学)|实分析|抽象代数|微分方程|\b(?:mth|maths?|mathematics|stat(?:s|istics)?|calculus|linear algebra|probability|real analysis|abstract algebra|differential equations?)\b/,
  ],
  [
    'physics',
    /物理|力学|电磁|量子|热力|\b(?:phy|phys|physics|mechanics|electromagnetism|electrodynamics|quantum|thermodynamics)\b/,
  ],
  [
    'cs',
    /计算机|算法|数据结构|操作系统|计网|计组|机器学习|编译|数据库|程序设计|\b(?:cs|cse|computer science|computer networks?|algorithms?|data structures?|operating systems?|machine learning|compilers?|databases?|programming)\b/,
  ],
  [
    'economics',
    /经济|金融|计量|宏观|微观|会计|博弈论|\b(?:econ|economics|econometrics|microeconomics|macroeconomics|fin|finance|financial|accounting|game theory)\b/,
  ],
  [
    'biomed',
    /生物|医学|解剖|药理|生理|生化|基因|免疫学|遗传学|\b(?:bio|biol|biology|biomedical|biochemistry|biostatistics|med|medical|medicine|anatomy|physiology|pharmacology|genetics|immunology)\b/,
  ],
  [
    'humanities',
    /(?<!算)法学|法律|历史|史学|哲学|(?<!天)文学|社会学|社会科学|政治|人文|社科|\b(?:law|hist|history|phil|philosophy|literature|sociology|political science|humanities)\b/,
  ],
]

export function suggestDisciplineFromCourseName(name: string): CourseDiscipline | null {
  // Separate department codes from numbers (MTH107, CS_101) without matching partial words.
  const title = name.normalize('NFKC').toLowerCase().replace(/[\d_]+/g, ' ')
  const matches = coursePatterns.filter(([, pattern]) => pattern.test(title))
  return matches.length === 1 ? matches[0][0] : null
}

function normalizeTerms(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[-‐‑–—\s]+/g, ' ')
    .replace(/ (?=[\u4e00-\u9fff])|(?<=[\u4e00-\u9fff]) /g, '')
    .trim()
}

// Build only the requested pack's tiny index. Prefer the longest phrase, so "central limit
// theorem" does not independently trigger "limit" in the analysis reference.
function buildIndex(pack: DisciplinePack) {
  const phrases = new Map<string, DisciplineRefDoc>()
  const entries = pack.docs.map((doc) => {
    for (const word of doc.keywords) {
      const term = normalizeTerms(word)
      phrases.set(term, doc)
      if (/[a-z]{4}$/.test(term) && !term.endsWith('s')) phrases.set(term + 's', doc)
    }
    return {
      doc,
      keywords: new Set(doc.keywords.flatMap((word) => tokenizeForRag(normalizeTerms(word)))),
      text: new Set(tokenizeForRag(`${doc.title}\n${doc.content}`)),
    }
  })
  const alternatives = [...phrases.keys()]
    .sort((a, b) => b.length - a.length)
    .map((term) => {
      const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      if (term.length === 1 && /[像核环域群]/.test(term)) {
        return `(?:(?<![\\u4e00-\\u9fff])|(?<=什么是))${term}(?![\\u4e00-\\u9fff])`
      }
      const left = /^[a-z0-9]/.test(term) ? '\\b' : ''
      const right = /[a-z0-9]$/.test(term) ? '\\b' : ''
      return left + escaped + right
    })
  return { entries, phrases, pattern: new RegExp(alternatives.join('|'), 'g') }
}

const indexes = new Map<Specialty, ReturnType<typeof buildIndex>>()

function lexicalScores(pack: DisciplinePack, query: string, terms: Set<string>) {
  const index = indexes.get(pack.discipline) ?? buildIndex(pack)
  indexes.set(pack.discipline, index)
  const expanded = new Set(tokenizeForRag(expandBilingualQuery(query)))
  const exact = new Set(query.match(index.pattern)?.map((term) => index.phrases.get(term)))

  return index.entries.map(({ doc, keywords, text }) => {
    let score = exact.has(doc) ? 4 : 0
    for (const term of terms) {
      if (term.length < 2 || /^\d/.test(term)) continue
      if (keywords.has(term)) score += 1
      else if (text.has(term)) score += 0.5
    }
    // Expansion can introduce broad terms like "theorem". Use it to rank, never as sole evidence.
    let bonus = 0
    for (const term of expanded) {
      if (!terms.has(term) && term.length > 1 && keywords.has(term)) bonus += 0.25
    }
    const threshold = exact.size ? 4 : 2
    return { doc, lexical: score >= threshold ? score + Math.min(bonus, 1) : 0 }
  })
}

async function denseScores(pack: DisciplinePack, query: string): Promise<Map<string, number>> {
  const scores = new Map<string, number>()
  try {
    const bridge = typeof window === 'undefined' ? null : getDesktopBridge()
    if (!bridge?.ragSearch) return scores
    const result = await bridge.ragSearch({
      query,
      chunks: pack.docs.map((doc) => ({ id: doc.id, text: `${doc.title}\n${doc.content}` })),
      topK: pack.docs.length,
    })
    if (result?.ok && result.available) {
      for (const { id, score } of result.results) {
        if (Number.isFinite(score) && pack.docs.some((doc) => doc.id === id)) scores.set(id, score)
      }
    }
  } catch {
    // The optional local encoder may be unavailable or still starting.
    scores.clear()
  }
  return scores
}

export async function retrieveDisciplineReferences(params: {
  discipline?: CourseDiscipline
  query: string
  topK?: number
}): Promise<{ pack: DisciplinePack | null; hits: DisciplineRefDoc[]; promptBlock: string }> {
  const pack = getDisciplinePack(params.discipline)
  if (!pack) return { pack: null, hits: [], promptBlock: '' }

  const query = params.query.trim()
  const limit = Math.max(0, Math.floor(params.topK ?? 2))
  // In an English sentence "did" is usually a verb. Keep the uppercase acronym and standalone queries.
  const normalized = normalizeTerms(query.replace(/\b[Dd]id(?=\s+[a-z])/g, ''))
  const terms = new Set(tokenizeForRag(normalized))
  const hits: DisciplineRefDoc[] = []
  if (limit > 0 && terms.size > 0) {
    const candidates = lexicalScores(pack, normalized, terms)
    const dense = await denseScores(pack, query)
    const [best, next = 0] = [...dense.values()].sort((a, b) => b - a)
    const ranked = candidates.map(({ doc, lexical }) => {
      const similarity = dense.get(doc.id) ?? 0
      // A semantic-only hit should stand out from neighboring topics in this small pack.
      const confident = similarity === best && best >= 0.38 && best - next >= 0.05
      const score = lexical > 0 || confident ? lexical + 2 * Math.max(0, similarity) : 0
      return { doc, score }
    })
    ranked.sort((a, b) => b.score - a.score)
    for (const { doc, score } of ranked) {
      if (!score || hits.length >= limit) break
      hits.push(doc)
    }
  }

  const promptBlock = [
    `【${pack.label}】${pack.tutorGuidance}`,
    '学生自己的课程资料优先于通用学科参考，勿将参考内容当作课程原文。',
    ...hits.map((doc) => `【学科参考·${doc.title}】\n${doc.content}`),
  ].join('\n')
  return { pack, hits, promptBlock }
}
