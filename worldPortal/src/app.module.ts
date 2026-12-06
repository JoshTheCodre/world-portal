import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { ProfileModule } from './profile/profile.module';
import { AuthModule } from './auth/auth.module';
import { UploadModule } from './upload/upload.module';
import { VisaRequirementModule } from './visa-requirement/visa-requirement.module';
import { VisaDocumentationModule } from './visa-documentation/visa-documentation.module';
import { PaymentModule } from './payment/payment.module';
import { PassportApplicationModule } from './passport-application/passport-application.module';
import { BankAccountModule } from './bank-account/bank-account.module';
import { OtpModule } from './otp/otp.module';
import { AgencyModule } from './agency/agency.module';
import { HireModule } from './hire/hire.module';
import { SeedModule } from './seed/seed.module';
import { NotificationModule } from './notification/notification.module';
import { ApplicantModule } from './applicant/applicant.module';
import { MeModule } from './me/me.module';
import { FlightsModule } from './flights/flights.module';
import { RateLimitModule } from './common/throttling/rate-limit.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    // Global rate limits; see src/common/throttling.
    RateLimitModule,
    PrismaModule,
    AuthModule,
    ProfileModule,
    UploadModule,
    VisaRequirementModule,
    VisaDocumentationModule,
    PaymentModule,
    PassportApplicationModule,
    BankAccountModule,
    OtpModule,
    AgencyModule,
    HireModule,
    SeedModule,
    NotificationModule,
    ApplicantModule,
    MeModule,
    FlightsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
