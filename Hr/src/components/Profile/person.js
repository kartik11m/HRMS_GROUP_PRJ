export const job=u=>u.job_title||u.designation||u.role
export const disabled=u=>['INACTIVE','RESIGNED'].includes((u.raw_status||'').toUpperCase())
export const presence=u=>disabled(u)?'Disabled':({ACTIVE:'Online',IDLE:'Away'})[u.status?.toUpperCase()]||'Offline'
