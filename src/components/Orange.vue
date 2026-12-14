<template>
  <svg class="orange" viewBox="0 0 224 164" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id="skin" cx=".3" cy=".2" r=".81">
        <stop stop-color="#ffdc79"/><stop offset=".42" stop-color="#ffad2a"/><stop offset=".77" stop-color="#ff8911"/><stop offset="1" stop-color="#db580d"/>
      </radialGradient>
      <linearGradient id="leaf" x1=".1" x2=".9" y1="0" y2="1">
        <stop stop-color="#79aa37"/><stop offset="1" stop-color="#13704b"/>
      </linearGradient>
      <radialGradient id="shadow"><stop stop-color="#91511a" stop-opacity=".45"/><stop offset="1" stop-color="#944a28" stop-opacity="0"/></radialGradient>
      <pattern id="pores" width="12" height="10" patternUnits="userSpaceOnUse">
        <circle cx="1" cy="1" r="1.1" fill="#ac4a0c"/><circle cx="8" cy="4" r="1.1" fill="#fff6b3"/>
        <circle cx="5" cy="8" r=".8" fill="#ac4a0c"/>
      </pattern>
    </defs>
    <ellipse cx="111" cy="145" rx="109" ry="17" fill="url(#shadow)" />
    <path d="M85 40c-39-9-68 11-70 45-2 42 31 60 68 60 40 0 68-21 68-61 0-30-30-55-66-44" fill="url(#skin)"/>
    <path d="M85 40c-39-9-68 11-70 45-2 42 31 60 68 60 40 0 68-21 68-61 0-30-30-55-66-44" fill="url(#pores)" opacity=".18"/>
    <path d="M34 72c3-9 12-15 24-18" stroke="#fff2c9" opacity=".78" stroke-linecap="round" stroke-width="6"/>
    <path d="M73 39c6 0 7-2 8-4l-5-5 10 4 8-2-3 6 9 3-13 1-9 3 2-4Z" fill="#65913a"/>
    <path d="M85 39c-2-11 2-19 5-24" stroke="#6e6332" stroke-linecap="round" stroke-width="5"/>
    <path d="M86 29C107 1 161 4 200 60c-35-18-79 16-114-31" fill="url(#leaf)"/>
    <path d="M86 29c32-7 86 9 114 31-35-18-79 16-114-31" fill="#15643b" opacity=".45"/>
    <path d="M89 28c35-4 70 6 105 28" stroke="#aad95d" stroke-width="1.8"/>
  </svg>
</template>
