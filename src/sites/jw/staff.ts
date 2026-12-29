/** 本学期开课、但教学网通讯录里还没有的任课教师。进首屏，只放名字和邮箱 */
const TEXT = `
数学科学学院|鄢敬之 jzyan|冉清波 qbran
物理学院|穆长河 chmu|翟立平 lpzhai
化学与材料学院|漆国华 ghqi|荣慧敏 hmrong
生命科学学院|辛若兰 rlxin|边晓川 xcbian
工程学院|尚文斌 wbshang|谷鸣 mgu
地球与空间学院|石砚秋 yqshi|卞少华 shbian|邬晨 cwu
信息学院|蒲建业 jypu|纪明朗 mlji|司马恪 ksima
网络空间安全学院|阮思齐 sqruan|牧原 ymu
管理与人文学院|梅知秋 zqmei|闵行之 xzmin|路一平 yplu|岑可望 kwcen|卓凡 fzhuo|佟立军 ljtong|查静 jzha|芮明 mrui|桑晓岚 xlsang
马克思主义学院|成国梁 glcheng|薄文清 wqbo
外语教学中心|秋若华 rhqiu|伍静宜 jywu|贝晓燕 xybei|盛怀民 hmsheng|简舒 sjian
体育教学部|高志刚 zggao|宁小雨 xyning|鲍俊 jbao|史铁军 tjshi|阎松 syan
`
export const EXTRA = TEXT.trim().split('\n').flatMap((l) => {
  const [unit, ...list] = l.split('|')
  return list.map((x) => {
    const [name, user] = x.split(' ')
    return { name, unit, mail: `${user}@nwst.edu.cn` }
  })
})
