from django.contrib import admin
from apps.accounts.models import SalonMembership, StaffProfile, User

admin.site.register(User)
admin.site.register(SalonMembership)
admin.site.register(StaffProfile)
