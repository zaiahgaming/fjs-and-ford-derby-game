// Keeps player names friendly. The two lists are made from the "List of Dirty, Naughty, Obscene, and
// Otherwise Bad Words" (LDNOOBW, https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words),
// used under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Changes: six languages merged, some words
// dropped, and every word stored as a scrambled code so the list itself can't be read here.
// It is a basic filter. It catches the usual words and simple disguises, not everything.
const BADWORDS = { any:  // blocked wherever they appear in a name
  '1ywp2k qb5o80 13guo95 z1c1es mqhidl v7s6it 94e4qo 1fp1q5f wjep6w yzgqu6 13yl14k wfe3yz 1sekopn gohosx pfq2hx 19rjbr6 lr5fdj l3vszi 191znty 1htcpx1 ' +
  '1lzueg3 1bra9bu phi02v m2iur4 zwanhs 1jv0kp9 7387iu 1ull9h3 1ubmu64 16jf6u5 1epznmu 1vb8jlq 16op402 1o2jgop 8n9820 1b2r4u1 1nkn9yp 1r3y0zf 1revru5 ' +
  '1eo29j1 14fkbtf fh8483 15vubwk 3ow9ln gwaley yvi33c 1fk6ame tcn9me 1y1pk5v x2reji 1pcg33z 18yxyyv 11e8lhw 1m6gtet 5w2ven yx7hki 244vyg 6kxjks p8b2ov ' +
  '15ctio9 1a6ebii ra21ld rzbhca 1nzdi6s 1a7k2ou t9kdqr cy3lwm 1c9fh6a r0bb7x 132vazu 1pji20e 19o7sz0 ugx6jf kumiss z75u5u eqorws uqygrm 1ne5s7q n057al ' +
  '12rsac5 1s5wlrc 1b9ei9x 19uogts io2faw wpm3td 5kxv08 ykn8e7 q7celv 2ifzen wtru0 1dldqgc s31e38 10xihbf 1gb8y0y 1jd80cy owx3az t1kpl7 1ajvsg0 1qlqpv9 ' +
  '8l14l6 1w6fsvs 13thoz9 1xvmuu4 1vvh6gb p0p8hf 1u18zvi 1t1hj11 1n7908r 1avte2w j426f4 7la94v 1457wh4 9chorx 1saxuls 1fqtnsl 1cqbzld 1gepina x68qpc ' +
  '1rd07dn 1vnw7t 1ujn2g7 a1rugb 1fe2xht fr0zu3 18mdytq 1atws4c zoniap cw5sfz dl2lv9 1gtcrsm 1ry26ve wrmwfp 12u3rrp 122v6pi 2r1dho kqad62 1mtzxqz 16ics0w ' +
  't5kgvc qusyl6 qy5s3y 2tpa4e 1m0vbbd 1wdvbgb gc2aul h4g14m miccy7 2g7ttf 1toyv72 1pimn1k 17skmy1 192aknu zpgo8q qn902o 10748qe fi25hm 1snrtdf mw5ahn ' +
  '10w411u 1jrirfg 1h486qh 1qu14sy 1binbgb 1e97kxe 1q9th6o a9pfzc axuga3 lbse55 13ukwqt 1yjgybl 1dgkyk4 jl46j eb3vxx pl3si5 1aavov6 yb0krv cahag5 1nc1svm ' +
  '19lk4e2 1p1uv49 40fdvk 1mh66ym 1vtioe1 nd58u7 1bovjdc 1vc55pm u793ec 1uyoy81 1j8db50 1cien0s 10s314d 1avfmok 6i2x4p 1cnrk16 1j1d1vs 5vjl74 139yxdt ' +
  '7hj2sn 1smf5ui 1o1ps64 h65tao 17u97tt 131ds1m 19x3vw8 10vvp7m iaifv6 1y8fxld alxa6s 1pui64u 1gh5t8v 7sm2f6 19pxp57 q46gdk 1a6eaj9 kly2vv 18f92hz ' +
  '9cniv8 zql1i3 1fo8x9s 6e8dxu 1gx5f11 tp9kdf yblboo pj7qbf 12puiis 1r0q734 1n0vedo 10yzs8e 1ewyjyb 1muzaxv 135k5d 6ilkeh 18qq7p9 ngd4e0 5q8l6p z6loae ' +
  '1qp8t09 1ymt139 nhk7rp 16cyylz c03x17 1drscr6 oiynjz o3rs8e 16tu8qi 1j0b41h 14h9oi0 1m24kth 4vw3ei 124vpgt 1vgj9iw 13kvcww 15qojne 24pvx1 jbold0 ' +
  'hwkbox 1ycbij3 f4lhit 1vhn6s4 1q5twaw mbg6m9 1ofe2ey 13plhte 2hglfh shyq6y 122p1jn 1lddeyu pbhlmq fj557c 16hao27 1vu6jsi 5zn972 pehdlk vi8muy 2004fv ' +
  'p938yu 3wnujx 16ynmf9 nwpd2n w1l9s4 lqohx5 1d1vnt krgari 1jtls70 1kxmpk6 lifv0a s2vhx0 u74m7v s73fy2 altwf7 1mov0o5 1gqyp30 15wv286 1kfz62j kp53nv ' +
  'bsmfyb 1wduqff 1pe98ze ivwrkk 1ygd0e9 1hnamxl 1pq875j ccykyw 1deb7ey 1bqhgx6 1523hgc 166srnm ulamse 10wlfni 1al0vsb z86d38 185li1t ves15p 1l6rj62 ' +
  'gsuveo vy81mf va3sah uaafgl evzz1x 1w91zn8 1yrs486 1wktobu qzk4k3 1wuhlyc of67m2 aff9i0 1on0gnc x05zqa vg1su4 138pgho 15mz6y3 1fqs3ji iq6mrg 16dnyit ' +
  '1jub4zb 1mnte35 i091c0 myzw88 1x0ftvd 6ihw0r 1xvlao3 khi14r mrmald f79hgw 10jldem 29c4dz 1fhzz46 b85hk5 15v26mp jvfkxr mt40h7 g0lfnq 1kuh7a6 2bfr91 ' +
  '1bcoi54 1x66o1s 1qe90v8 tbl9et 723n61 1w4w5zf 10aipym 1v74upu xxb54h 1yjofe2 8137mh 1l8c6t2 17k0hsp 1boeomu 9j40r5 1mogno8 185bclu a9yzq9 19rhyo ' +
  'ugnp5f 1xfgh2i 18i0pb9 y5g20b 18xz4u6 g9365r 1qwi0am uc2dhr 15txfiu r8qce jeo4w1 4ylhdv axkljm 18z3p8a hl3vp6 1kg5fnu 15li6jh nzn55j egxquc 1dqmqaf ' +
  '1u7cukm 107arti ebz11q 9vttir fua18s 6c94ur rd5t67 59pbqp 1jflffs wjhhi6 1stsk6j fvuv5v hjx04z 1humnlm 1y913i4 12wuewk 1da7a5u 1t9lqj5 1acjltl nxyij2 ' +
  'js1bmi 14n9r6g nestn7 kz67nu vnnoew 1ec3y46 1biz868 1lsnoc6 64tmgz b9jxbe 1afrhox 171q0ih 1fiv6qp 1b8zh2n q3rjgs sxuor2 1032mzp 243t5y 5f1lov 7flhv5 ' +
  'xrm6cc 1lnzawm f3wwy cu748w b2ga2s 1j5xmdm 1hehmg8 1dyoz9y 13sac7r i5myg9 156ieit 1h839tv 1q4okex nnj92q 1x8a751 wppp1k 1py54ae sln2a1 1p6b7t6 1vlgagk ' +
  'pc1mej wn47zj 12nqjhu 1kzat1m 1c0j5w8 f0na6f 2py6j2 14mr22w rxapi8 1v43hv3 1dpj7g1 1bxkom4 53er6y rglo6i sllfbt mpse0f gdno5 hd8zfa 1jqvs6d 1ul6uy3 ' +
  '1nwvla7 2wkr7b 17yzihk 5rrzd4 1e7sp77 1msoj6w dlaq5w 1u79ftd 9xjsia 1hsgrcx 1vb2a2q srhr74 z1mfp8 7vosae wo3drq 1803a2s 1x44dn7 bvd9vx u0gxz4 rzttli ' +
  'sg56ha 165ri6r i1u1xn 24lqyv 1x4jhxr lchlpz 1mqw5f6 zddo1p 131l088 5k9dg1 1cywc0u 10wnh8w zsp2h0 101vgj1 xn5nk4 1hmaz97 yjmoep wvp28v 50gkdz tt6zzg ' +
  'qoscjs s1rse6 3rafwl tp4iry 1iq5g1c 1mfxmkc uqxoa4 fs6mhn 1cukkhy 1wgdlyz dzkmf6 tvpd79 1m0sdzf vfz1zn 2poh0a 1fwi4q aadelw cigj5m 1xpa0gv 1f4cxia ' +
  'h9pkcj 1c4gl3p 117426n 1vk7svc 1mnze2m c3s8ii dh6dhw cm4clx dq2rdt emn99c 1m1s6wm 4cxux9 1ncvtp6 enwi1n 1t22tj9 lh176n 1gibdm8 1j4bsht 1aqjj77 7trtck ' +
  '1kcbvff ys8u04 98nwx g49kee 6u068j 180e6c8 1rjczhc 1skxa7n 1dqvqz3 t617o8 nx4me9 11n3kk7 vp18uk s2cop0 1k29tze s6bae5 173irjr 1af4d4w c5j37 1tx0v9w ' +
  '5iangp umdyqm 1mo9kg0 y7lml9 ek19p1 1xtxtji 1do392b 1retc58 mqsqxr bsm9me 1fqbm9s 11hnner 73rpds 1e675n8 1mw2np3 1ejphve 1s5aq3i 849j2v 1hwdho8 ejo3lb ' +
  'tt64qu cq08xz vld9bp 14oioto 1wg9j5q 1ggklj3 1sv31pl crt05e 1ec4xlg i4itv 1mrdohj 1lybpxq 1bufm32 19ma9xk 1xr2f51 kklb4h p0l97z 15q02r7 18ihc22 8cula2 ' +
  '1x3smxq 1gy0tht bewlea slyeyw 1indnnz s1z7ky 16ujari 8tq97j 1tt1uhf 1jn0003 138xudt 131c4x0 dt5tws 1ufncfq fuk2yb 16wg084 12mmi3r oqnw7z 17v7utr ' +
  '16pmvj6 144afmz y4lca2 13bwkif twtcup gfspee 17r6zbp 1pxwk4e 1v3ahhl 1qoexk5 7f8gta 1t8kcrc 10uwxrl 5c735d yqyrba h43l7g jgykx3 12yomzc a1kdpo o7saxn ' +
  '16bjig 1uoctld 1pwm1ei 1s2d7w1 17yua12 y3y0bc 1m8sozs 15gungp x1jgui 5lfmvw 117i40h 19hzfa4 u137ir 1dplywy pywtkf n4ngv 1ya1s92 yzue6a 1bf4gt w3vzn4 ' +
  '1bhx5zf 18fu09e 1ftyb7f 1994bn8 12g3ip5 1r8hqmt 18q1ywb lis3dn zf119d 11wvw20 18egu1g 1he14ew 7whyei 1bkx543 16y4xyb 8aou01 g8mk0m ixp3o7 1djgn5q ' +
  '1tqk83u qn98o2 14wo4jl 9rksnd 1qdp4un yiobrk j8epye 1m4se6s f4xkuk i5mh34 qelw6 leau5e qp9qhd 19ae5jd k7bmzu d1y67v 1u6f1kd 1imcv31 1j681yy 1fetn85 ' +
  '1my0h2x 1awepxs 1amv27i 1d8q86w yqmsl2 1ekdun0 1b8imbc f0i3el b6k8lr d7bp0f nwbjkl 1lasy3c vrbo3t 15upjlx 3qqusy ij6h4e cnz7ed tdgm8r 1g5khm7 11nf1yo ' +
  '8bp4qn 1jwguyz 1etz3z yv8jew 2zluy1 gyxtu9 1ijokbt 129lz5v 1p7xaa7 78yssp 1iascji 9lhqz7 xo5m7m 1e9lgdi s8kkbt 1oi379l istvhb nv6k6d 9dxyw4 1uqjxzr ' +
  'jcqysc 1q9hs5f 6ntgzh 1giz9rs 1sjtxg 84uji9 1xoclys g8wk0c u2ryod xvd53k r70w8n 1zmktr 1jm2ods 83e1ju 1h6htik 1c02eog 14cnybl 1pvm9zp i9xm3f l8ang8 ' +
  'nkp7xu 8mbv0n 142ct8g 19lrz3v 15vaekw y5odgs 1swmnty 8cif9q gvrxub 13r1lwc 1hmoxms 15vdxh2 kz2512 1qfpl51 1ws80sm 2vgx79 zwea40 1l2tv1n hu4s4j 1xxrrjw ' +
  't5hvb7 1ctfnjz 1pbtuve 8h22ts 8rrc78 1dz6to7 12hthqq 9fkcq3 1h8kd5s 17kfwbo 1m8wl12 1jdqkhc 9otzv1 etat5p 29z6e9 1xcfap 1j0jgal gvo4po 1uou3cj 1kxfdrz ' +
  'pg9hux 1nobxnq 4ownha m6nipb 1spjnrm 72yof5 1g2ew7c kdk2x7 npfb8v 6da4kv 1fp77se ',
  whole:  // short ones that also hide inside ordinary words, so only blocked on their own
  '1aa0xqj 1g4wmwe dzx596 rod1py susqjs o5pdfr 1npkzk5 gngj42 1v7p2w2 1tuoqs8 1468dz5 1ddoja5 1t2mg9e 178w8xt 150zfe1 z4446r 1nmn41y 120hcjv 1mb5nmv ' +
  '1aphvlf 1nqu4as 5kl94a aawr7v 1esczzy 19o6l49 zk9ty6 8sdngi 1mm4jvw wmjpjg 18opgu 1doppeb k37i1h 13ig1zx pehdlk 1rzpjqy 1pgwj92 fq5ed4 7wp5fn 1dda69h ' +
  '1dernnq 1rjoaq9 15w5ccw jyg210 1gglqc1 12ehn81 9qxjtx 1euy1f5 fw7bk 4hb35l 146nw1y 20ekfr w44bqz 1g2jr4x 1hae3hi 16xyyoi tjywxf 18ugufq pqrzwa wq7c6b ' +
  '1xo3l15 hdwc16 1sep0if 8rs0ey 1yv8fki 1ogkor8 1m3veaa 15uli7s 1ciqsgs qntq2z 19x2mwg 1pg9q8a yx7c10 955qmz 132i19f cf9gn3 1buccgc 1pxpk16 1m1v4bk ' +
  '1lcngrf orw7b9 ka3v73 podr3b 1extm4i e2pxwl 1qi9ao2 r0k4w8 1r1fa55 14ncz9r 1oa261q flty2x hbll45 lyufi4 1os2wyf 1vvsz3y 1ad696b 18b9z6a ykunl6 1yzj1e7 ' +
  '18ujuou 11zrq99 1sp08pv t3oju1 5qdp8 1gmbz7s 1nsq0mh k5vuim h1pwjj u5c7lu kodkso io77ch 1a3lsz9 x18ju8 1mz6uzo 1j529y9 u5jjez 175delj varad6 1rumgah ' };
const nameOk = (() => {
  const set = s => new Set(s.trim().split(' ')), any = set(BADWORDS.any), whole = set(BADWORDS.whole), look = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 6: 'g', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '|': 'i', '+': 't', '(': 'c', '\u20ac': 'e', '\u0430': 'a', '\u0435': 'e', '\u043e': 'o', '\u0441': 'c', '\u0440': 'p', '\u0445': 'x', '\u0443': 'y', '\u0456': 'i' };
  const code = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }, once = s => s.replace(/(.)\1+/g, '$1'), twice = s => s.replace(/(.)\1\1+/g, '$1$1'), fine = /nigerian?|therapist|dickens|scunthorpe|snigger/gi, names = /(^|[^a-z])(?:bob|bobby|johnny)(?=[^a-z5$]|$)/gi; // real names the list would catch
  return name => {
    // undo accents, look-alike characters, spacing and repeated letters before checking
    const low = String(name).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(fine, ' ').replace(names, '$1 '), says = s => { const l = [...s.toLowerCase()].map(c => look[c] || c).join(''), all = once(l.replace(/[^a-z]/g, '')); for (let i = 0; i < all.length; i++) for (let n = 3; n <= 24 && i+n <= all.length; n++) if (any.has(code(all.slice(i, i+n)))) return false; return ![l.replace(/[^a-z]/g, ''), ...l.split(/[^a-z]+/)].some(w => w && [twice(w), once(w)].some(q => whole.has(code(q)) || whole.has(code(q.replace(/s$/, ''))))); };
    return says(low) && says(low.replace(/1/g, 'l')) && says(low.replace(/[^\p{L}\s]/gu, '')) && says(low.replace(/([a-z])([A-Z])/g, '$1 $2'));
  };
})();
