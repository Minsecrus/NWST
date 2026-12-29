import { MOMO } from '../../people.mjs'

export default (r) => {
  r.desc('配置文件搬家')

  r.commit(MOMO, '2020-11-15 00:20:39', '重装系统第三次了，这次一定存下来！', {
    vimrc: '" 够用就行，不装插件\nset nocompatible\nsyntax on\nset number\nset tabstop=4 shiftwidth=4 expandtab\nset hlsearch incsearch ignorecase smartcase\nset backspace=indent,eol,start\n" 退出插入模式不想伸手够 Esc\ninoremap jk <Esc>\n" Makefile 里必须是真的制表符\nautocmd FileType make setlocal noexpandtab\n',
    bashrc: "alias ll='ls -alF'\nalias ..='cd ..'\nalias gs='git status'\nalias gl='git log --oneline --graph --all'\n\nexport EDITOR=vim\nexport HISTSIZE=100000\nexport HISTCONTROL=ignoredups\n\n# 目录名太长的时候只留最后两段\nPROMPT_DIRTRIM=2\n",
    'install.sh': '#!/bin/sh\n# 把这里的文件链接到家目录。已经有的先改名留着\ncd "$(dirname "$0")"\nfor f in vimrc bashrc; do\n    [ -e ~/.$f ] && mv ~/.$f ~/.$f.old\n    ln -s "$PWD/$f" ~/.$f\ndone\n',
    'README.md': '# dotfiles\n\n```\ngit clone https://git.lug.nwst.edu.cn/momo_/dotfiles.git ~/dotfiles\n~/dotfiles/install.sh\n```\n\n抄之前先看一遍里面写了什么，别人的习惯不一定是你的习惯～\n',
  })
  r.commit(MOMO, '2021-01-09 19:42:17', 'rm 前面加 -i（原因不说了）', { bashrc: [["alias gs='git status'", "alias rm='rm -i'\nalias gs='git status'"]] })
  r.commit(MOMO, '2021-03-21 14:55:03', 'rm -i 去掉。习惯了它会问，去别人的机器上就惨了', { bashrc: [["alias rm='rm -i'\n", '']] })
  r.commit(MOMO, '2022-06-19 10:08:44', 'gitconfig 也放进来，邮箱记得改成你自己的！', {
    gitconfig: '[user]\n\tname = 莫雨桐\n\temail = momo_@mail.nwst.edu.cn\n[alias]\n\tlg = log --oneline --graph --all\n\tundo = reset --soft HEAD~1\n[pull]\n\trebase = true\n[init]\n\tdefaultBranch = main\n',
    'install.sh': [['for f in vimrc bashrc; do', 'for f in vimrc bashrc gitconfig; do']],
  })
}
