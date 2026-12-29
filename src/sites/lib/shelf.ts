import { BOOK } from '@/kernel/facts'

/**
 * 东图四楼 O231 那一格，按架位从左到右。沈念拍的照片（scenes/shelf）和馆藏目录都从这里取，
 * 两边必须是同一批书：玩家会拿照片里的书名去检索。A84 不在架上，照片里它的位置空着。
 */
export const SHELF: { no: string; year: number; title: string; by: string; press: string; subjects: string }[] = [
  { no: 'A12', year: 1986, title: '工程控制基础', by: '艾文涛', press: '机械工业出版社', subjects: '工程控制论、自动控制理论' },
  { no: 'A24', year: 1980, title: '伺服机构原理', by: '安秉哲', press: '国防工业出版社', subjects: '伺服机构、反馈控制' },
  { no: 'A31', year: 1981, title: '自动调节系统的品质分析', by: '安世昌', press: '上海科学技术出版社', subjects: '自动调节、系统分析' },
  { no: 'A52', year: 1985, title: '反馈系统导引', by: '安维良', press: '科学出版社', subjects: '反馈控制、控制论' },
  { no: 'A52', year: 1996, title: '线性系统理论', by: '安维良', press: '科学出版社', subjects: '线性系统' },
  { no: 'A76', year: 1988, title: '控制系统的稳定性', by: '敖国桢', press: '国防工业出版社', subjects: '稳定性、控制系统' },
  { no: 'B12', year: 1983, title: '生物系统中的控制与通信', by: '白云亭', press: '科学出版社', subjects: '生物控制论、信息论' },
  { no: 'B23', year: 2004, title: '现代控制理论基础', by: '包力行', press: '哈尔滨工业大学出版社', subjects: '现代控制理论' },
  { no: 'B47', year: 1991, title: '大系统的递阶控制', by: '卞若川', press: '东北工学院出版社', subjects: '大系统理论、递阶控制' },
  { no: 'C19', year: 1985, title: '最优过程的数学理论', by: '柴敬之', press: '上海科学技术出版社', subjects: '最优控制、变分法' },
  { no: 'C45', year: 1998, title: '随机控制', by: '陈望远', press: '清华大学出版社', subjects: '随机控制、随机过程' },
  { no: 'D39', year: 1987, title: '系统辨识', by: '邓一鸣', press: '电力工业出版社', subjects: '系统辨识、参数估计' },
  { no: 'D56', year: 1993, title: '模糊控制', by: '丁秋实', press: '航空工业出版社', subjects: '模糊控制、模糊数学' },
  { no: 'F22', year: 1982, title: '自动控制原理习题集', by: '方克俭', press: '高等教育出版社', subjects: '自动控制理论、题解' },
]
/** 《控制论导论》的著者号，插在 A76 和 B12 之间 */
export const GAP = BOOK.call.split(' / ')[1]
